"""Model backends.

transformers  - a Hugging Face sequence-classification model, loaded from MODEL_DIR (baked into the
                image at build time) or downloaded from MODEL_ID. A four-way model fine-tuned with
                training/train_final.py is used as is; a three-way NLI model is used zero-shot.
stub          - a word-overlap rule with no model, for local development and tests only.
"""
from __future__ import annotations

import os
import re
import threading
from pathlib import Path

import numpy as np

from .decode import TASK_LABELS, two_order_fourway, two_order_zeroshot


class StubBackend:
    """No model: 'trail running shoes' is narrower than 'running shoes' because it contains all its words."""

    name, mode, ready = "stub-word-overlap", "stub", True

    @staticmethod
    def _words(s: str) -> set[str]:
        return set(re.findall(r"\w+", s.lower()))

    def score(self, pairs: list[tuple[str, str]]) -> np.ndarray:
        out = []
        for a, b in pairs:
            wa, wb = self._words(a), self._words(b)
            if wa == wb:
                row = [0.85, 0.05, 0.05, 0.05]
            elif wb and wb < wa:
                row = [0.05, 0.85, 0.05, 0.05]
            elif wa and wa < wb:
                row = [0.05, 0.05, 0.85, 0.05]
            else:
                row = [0.05, 0.05, 0.05, 0.85]
            out.append(row)
        return np.array(out, dtype=np.float64).reshape(-1, 4)


class TransformersBackend:
    def __init__(self, model_id: str, model_dir: str | None, neg_offset: float, batch_size: int, max_len: int):
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        threads = int(os.environ.get("TORCH_THREADS", "0"))
        if threads > 0:
            torch.set_num_threads(threads)
        source = model_id
        if model_dir and Path(model_dir, "config.json").exists():
            baked = Path(model_dir, ".model_id")
            # use the copy baked into the image unless MODEL_ID now names a different model
            if not baked.exists() or baked.read_text().strip() == model_id:
                source = model_dir
        token = os.environ.get("HF_TOKEN") or None
        self.tok = AutoTokenizer.from_pretrained(source, token=token)
        self.model = AutoModelForSequenceClassification.from_pretrained(source, token=token).eval()
        self.torch, self.batch_size, self.max_len, self.neg_offset = torch, batch_size, max_len, neg_offset
        self.name = os.environ.get("MODEL_NAME") or model_id

        labels = {i: str(l).upper() for i, l in self.model.config.id2label.items()}
        if self.model.config.num_labels == 4 and [labels[i] for i in range(4)] == TASK_LABELS:
            self.mode = "finetuned"
        else:
            ent = [i for i, l in labels.items() if l.startswith("ENTAIL")]
            if not ent:
                raise ValueError(f"model {source} has neither the four task labels nor an entailment label: {labels}")
            self.mode, self.entail = "zeroshot", ent[0]
        self.ready = True

    def _logp(self, a: list[str], b: list[str]) -> np.ndarray:
        torch, rows = self.torch, []
        with torch.inference_mode():
            for i in range(0, len(a), self.batch_size):
                x = self.tok(a[i:i + self.batch_size], b[i:i + self.batch_size], padding=True, truncation=True,
                             max_length=self.max_len, return_tensors="pt")
                rows.append(torch.log_softmax(self.model(**x).logits.float(), -1).numpy())
        return np.concatenate(rows) if rows else np.zeros((0, self.model.config.num_labels))

    def score(self, pairs: list[tuple[str, str]]) -> np.ndarray:
        # both orders of every pair in one pass
        a = [p[0] for p in pairs] + [p[1] for p in pairs]
        b = [p[1] for p in pairs] + [p[0] for p in pairs]
        lp = self._logp(a, b)
        n = len(pairs)
        if self.mode == "finetuned":
            return two_order_fourway(lp[:n], lp[n:], self.neg_offset)
        e = np.exp(lp[:, self.entail])
        return two_order_zeroshot(e[:n], e[n:])


_lock, _backend = threading.Lock(), None


def get_backend():
    """Load the backend once, on first use (the container may start before the model is needed)."""
    global _backend
    with _lock:
        if _backend is None:
            kind = os.environ.get("BACKEND", "transformers")
            if kind == "stub":
                _backend = StubBackend()
            else:
                _backend = TransformersBackend(
                    model_id=os.environ.get("MODEL_ID", "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7"),
                    model_dir=os.environ.get("MODEL_DIR", "/model"),
                    neg_offset=float(os.environ.get("NEG_OFFSET", "0")),
                    batch_size=int(os.environ.get("BATCH_SIZE", "64")),
                    max_len=int(os.environ.get("MAX_LEN", "64")),
                )
        return _backend
