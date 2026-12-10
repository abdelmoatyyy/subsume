"""Train the production model on all DiCo-NLI training pairs, check it on the development set, and publish it.

Same recipe as the SemEval system (joint multilingual views, each pair plus its reversed copy in every
batch, NEG loss weight 0.5), but trained once on all 1,760 pairs for a fixed number of epochs instead of
five cross-validation folds. Run it on a GPU (Kaggle or Colab):

    git clone https://github.com/ilopezgazpio/SemEval-2027-Task-2-DiCo-NLI task
    pip install -r training/requirements.txt
    python training/train_final.py --data task/final_data --out subsume-mdeberta-v1 \
        --push your-org/subsume-mdeberta-v1          # needs HF_TOKEN with write access

The saved model has the four task labels, so the inference service detects it as "finetuned".
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn.functional as F
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup, set_seed

LABELS = ["EQUIVALENCE", "FORWARD_ENTAILMENT", "BACKWARD_ENTAILMENT", "NEGATIVE_OTHER"]
REV = [0, 2, 1, 3]
LANGS = ["en", "es", "eu"]
SAME, CROSS = [(l, l) for l in LANGS], [(a, b) for a in LANGS for b in LANGS if a != b]

p = argparse.ArgumentParser()
p.add_argument("--data", required=True, help="the final_data folder of the official task repository")
p.add_argument("--out", required=True, help="folder to save the model in")
p.add_argument("--model", default="MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7")
p.add_argument("--lr", type=float, default=2e-5)
p.add_argument("--epochs", type=int, default=4, help="4 = median best epoch over our cross-validation folds")
p.add_argument("--bs", type=int, default=16)
p.add_argument("--views", type=int, default=4)
p.add_argument("--negw", type=float, default=0.5)
p.add_argument("--max-len", type=int, default=64)
p.add_argument("--seed", type=int, default=13)
p.add_argument("--fp16", action="store_true", help="mixed precision (we used it for XLM-R, not for mDeBERTa)")
p.add_argument("--limit", type=int, default=0, help="train on this many pairs only (smoke test)")
p.add_argument("--extra", help="optional CSV of extra pairs (columns a,b,label in one language), e.g. customer corrections")
p.add_argument("--push", help="Hugging Face Hub repository to upload the model to")
args = p.parse_args()
set_seed(args.seed)
dev_ = "cuda" if torch.cuda.is_available() else "cpu"


def read(split):
    frames = []
    for t in (1, 2, 3, 4):
        d = pd.read_csv(Path(args.data) / split / f"dico_nli_{split}_track{t}_reference.csv", keep_default_na=False)
        d["track"], d["y"] = t, d.label.map(LABELS.index)
        d["orient"] = d.instance_id.str.split("__").str[-1]
        frames.append(d)
    return pd.concat(frames, ignore_index=True)


train, dev = read("train"), read("dev")
orig = train[(train.orient == "original") & (train.track < 4)]
P = orig.drop_duplicates("pair_id").set_index("pair_id")[["y"]]
for lang, g in orig.groupby("text1_lang"):
    g = g.set_index("pair_id")
    P[f"a_{lang}"], P[f"b_{lang}"] = g.text1, g.text2
P = P.reset_index()
if args.limit:
    P = P.sample(min(args.limit, len(P)), random_state=0).reset_index(drop=True)
extra = pd.read_csv(args.extra) if args.extra else None
print(f"{len(P)} training pairs" + (f" + {len(extra)} extra pairs" if extra is not None else ""))

tok = AutoTokenizer.from_pretrained(args.model)
model = AutoModelForSequenceClassification.from_pretrained(
    args.model, num_labels=4, ignore_mismatched_sizes=True,
    id2label=dict(enumerate(LABELS)), label2id={l: i for i, l in enumerate(LABELS)}).float().to(dev_)
params = {n: q for n, q in model.named_parameters() if q.requires_grad}
is_head = lambda n: n.startswith(("classifier", "pooler"))  # noqa: E731 - new head: 10x learning rate
opt = torch.optim.AdamW([{"params": [q for n, q in params.items() if not is_head(n)], "lr": args.lr},
                         {"params": [q for n, q in params.items() if is_head(n)], "lr": 10 * args.lr}],
                        weight_decay=0.01, eps=1e-6)
n_items = len(P) * args.views + (len(extra) if extra is not None else 0)
steps = args.epochs * math.ceil(n_items / args.bs)
sched = get_linear_schedule_with_warmup(opt, int(0.1 * steps), steps)
amp = args.fp16 and dev_ == "cuda"
scaler = torch.amp.GradScaler("cuda", enabled=amp)
weight, rev = torch.tensor([1, 1, 1, args.negw], device=dev_), torch.tensor(REV, device=dev_)


def logits(a, b):
    x = tok(list(a), list(b), padding=True, truncation=True, max_length=args.max_len, return_tensors="pt").to(dev_)
    with torch.autocast(dev_, dtype=torch.float16, enabled=amp):
        return model(**x).logits.float()


def epoch_items(ep):
    """(a, b, y) items of one epoch: every pair in half same-language, half cross-language views."""
    r, h, out = np.random.default_rng(args.seed), args.views // 2, []
    for i in range(len(P)):
        s, c = r.permutation(3), r.permutation(6)
        views = [SAME[s[(ep * h + k) % 3]] for k in range(h)] + [CROSS[c[(ep * h + k) % 6]] for k in range(h)]
        out += [(P[f"a_{la}"][i], P[f"b_{lb}"][i], int(P.y[i])) for la, lb in views]
    if extra is not None:
        out += [(a, b, LABELS.index(l)) for a, b, l in zip(extra.a, extra.b, extra.label)]
    np.random.default_rng(args.seed * 1000 + ep).shuffle(out)
    return out


for ep in range(args.epochs):
    model.train()
    items, total = epoch_items(ep), 0.0
    for s in range(0, len(items), args.bs):
        batch = items[s:s + args.bs]
        a, b, y = [x[0] for x in batch], [x[1] for x in batch], torch.tensor([x[2] for x in batch], device=dev_)
        z = logits(a + b, b + a)                               # each pair and its reversed copy
        n = len(batch)
        loss = F.cross_entropy(z[:n], y, weight=weight) + F.cross_entropy(z[n:], rev[y], weight=weight)
        scaler.scale(loss).backward()
        scaler.unscale_(opt)
        torch.nn.utils.clip_grad_norm_(list(params.values()), 1.0)
        scaler.step(opt), scaler.update(), sched.step(), opt.zero_grad(set_to_none=True)
        total += loss.item() * n
    print(f"epoch {ep + 1}/{args.epochs}  loss {total / len(items):.4f}", flush=True)


@torch.no_grad()
def two_order_predict(d, bs=256):
    model.eval()
    lp = lambda a, b: torch.cat([F.log_softmax(logits(a[i:i + bs], b[i:i + bs]), -1).cpu()  # noqa: E731
                                 for i in range(0, len(a), bs)]).numpy()
    a, b = list(d.text1), list(d.text2)
    return (lp(a, b) + lp(b, a)[:, REV]).argmax(1)


def weighted_f1(y, p):
    M = np.bincount(y * 4 + p, minlength=16).reshape(4, 4)
    n = M.sum(1)
    return float((2 * np.diag(M) / np.maximum(M.sum(0) + n, 1) * n).sum() / n.sum())


pred = two_order_predict(dev)
scores = {name: weighted_f1(dev.y.values[m], pred[m]) for name, m in
          (("en", dev.track == 1), ("es", dev.track == 2), ("eu", dev.track == 3), ("mixed", dev.track == 4))}
scores["mean"] = float(np.mean(list(scores.values())))
print("development Weighted F1:", json.dumps({k: round(v, 3) for k, v in scores.items()}))

out = Path(args.out)
model.save_pretrained(out)
tok.save_pretrained(out)
(out / "subsume_eval.json").write_text(json.dumps({"dev_weighted_f1": scores, "args": vars(args)}, indent=2))
print(f"saved to {out}")
if args.push:
    model.push_to_hub(args.push, private=True)
    tok.push_to_hub(args.push, private=True)
    print(f"pushed to https://huggingface.co/{args.push} (private)")
