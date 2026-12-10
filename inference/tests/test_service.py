"""Tests run offline: tiny randomly initialised BERT models stand in for the real ones."""
import importlib

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import decode


# ---------- decoding ----------

def test_fourway_reverse_is_mirror():
    rng = np.random.default_rng(0)
    lp_ab, lp_ba = np.log(rng.dirichlet(np.ones(4), 50)), np.log(rng.dirichlet(np.ones(4), 50))
    fwd = decode.two_order_fourway(lp_ab, lp_ba, neg_offset=0.7)
    bwd = decode.two_order_fourway(lp_ba, lp_ab, neg_offset=0.7)
    assert np.allclose(fwd.sum(1), 1)
    assert np.allclose(fwd[:, decode.REV], bwd)          # (B, A) is exactly the mirror of (A, B)


def test_zeroshot_mapping():
    p = decode.two_order_zeroshot(np.array([0.95, 0.95, 0.02, 0.02]), np.array([0.95, 0.02, 0.95, 0.02]))
    assert [decode.RELATIONS[i] for i in p.argmax(1)] == ["same", "narrower", "broader", "unrelated"]
    assert np.allclose(p.sum(1), 1)


def test_results_shape():
    r = decode.to_results(np.array([[0.1, 0.7, 0.1, 0.1]]))[0]
    assert r["relation"] == "narrower" and r["label"] == "FORWARD_ENTAILMENT" and r["reverse"] == "broader"
    assert set(r["scores"]) == set(decode.RELATIONS)


# ---------- tiny local models ----------

def _tiny_model(path, labels):
    from transformers import BertConfig, BertForSequenceClassification, BertTokenizer
    words = "[PAD] [UNK] [CLS] [SEP] [MASK] running trail shoes shoe missiles ballistic the a of".split()
    path.mkdir(parents=True, exist_ok=True)
    (path / "vocab.txt").write_text("\n".join(words))
    BertTokenizer(str(path / "vocab.txt")).save_pretrained(path)
    cfg = BertConfig(vocab_size=len(words), hidden_size=32, num_hidden_layers=1, num_attention_heads=2,
                     intermediate_size=64, num_labels=len(labels),
                     id2label=dict(enumerate(labels)), label2id={l: i for i, l in enumerate(labels)})
    BertForSequenceClassification(cfg).save_pretrained(path)
    return str(path)


@pytest.fixture
def load(monkeypatch):
    def _load(**env):
        for k, v in env.items():
            monkeypatch.setenv(k, v)
        from app import model
        importlib.reload(model)
        return model.get_backend()
    return _load


def test_finetuned_backend(tmp_path, load):
    d = _tiny_model(tmp_path / "ft", decode.TASK_LABELS)
    b = load(BACKEND="transformers", MODEL_DIR=d, MODEL_ID="unused")
    assert b.mode == "finetuned"
    p = b.score([("trail running shoes", "running shoes"), ("running shoes", "trail running shoes")])
    assert p.shape == (2, 4) and np.allclose(p.sum(1), 1)
    assert np.allclose(p[0][decode.REV], p[1], atol=1e-5)


def test_zeroshot_backend(tmp_path, load):
    d = _tiny_model(tmp_path / "zs", ["entailment", "neutral", "contradiction"])
    b = load(BACKEND="transformers", MODEL_DIR=d, MODEL_ID="unused")
    assert b.mode == "zeroshot"
    p = b.score([("ballistic missiles", "missiles"), ("missiles", "ballistic missiles")])
    assert np.allclose(p[0][decode.REV], p[1], atol=1e-5)


# ---------- HTTP API ----------

@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("BACKEND", "stub")
    monkeypatch.setenv("SERVICE_TOKEN", "secret")
    from app import main, model
    importlib.reload(model)
    importlib.reload(main)
    return TestClient(main.app)


def test_token_required(client):
    body = {"pairs": [{"a": "trail running shoes", "b": "running shoes"}]}
    assert client.post("/v1/relate", json=body).status_code == 401
    assert client.post("/v1/relate", json=body, headers={"X-Service-Token": "wrong"}).status_code == 401
    r = client.post("/v1/relate", json=body, headers={"X-Service-Token": "secret"})
    assert r.status_code == 200
    res = r.json()["results"][0]
    assert res["relation"] == "narrower" and res["reverse"] == "broader"


def test_validation(client):
    h = {"X-Service-Token": "secret"}
    assert client.post("/v1/relate", json={"pairs": []}, headers=h).status_code == 422
    assert client.post("/v1/relate", json={"pairs": [{"a": "x" * 201, "b": "y"}]}, headers=h).status_code == 422
    assert client.post("/v1/relate", json={"pairs": [{"a": "   ", "b": "y"}]}, headers=h).status_code == 422


def test_health(client):
    assert client.get("/health").json()["status"] == "ok"


def test_runtime_model_id_overrides_baked_model(tmp_path, load):
    baked = _tiny_model(tmp_path / "baked", ["entailment", "neutral", "contradiction"])
    (tmp_path / "baked" / ".model_id").write_text("some/old-model")
    tuned = _tiny_model(tmp_path / "tuned", decode.TASK_LABELS)
    b = load(BACKEND="transformers", MODEL_DIR=baked, MODEL_ID=tuned)
    assert b.mode == "finetuned"          # MODEL_ID names another model, so the baked copy is skipped
