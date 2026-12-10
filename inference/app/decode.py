"""Turn model outputs into the four relations, reading every pair in both orders.

Relations are reported from the point of view of phrase A:
  same      - A and B mean the same            (task label EQUIVALENCE)
  narrower  - every A is a B: A implies B      (FORWARD_ENTAILMENT)
  broader   - every B is an A: B implies A     (BACKWARD_ENTAILMENT)
  unrelated - none of the above                (NEGATIVE_OTHER)
"""
from __future__ import annotations

import numpy as np

RELATIONS = ["same", "narrower", "broader", "unrelated"]
TASK_LABELS = ["EQUIVALENCE", "FORWARD_ENTAILMENT", "BACKWARD_ENTAILMENT", "NEGATIVE_OTHER"]
REV = [0, 2, 1, 3]  # the relation of (B, A) given the relation of (A, B)


def _softmax(x: np.ndarray) -> np.ndarray:
    z = x - x.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def two_order_fourway(logp_ab: np.ndarray, logp_ba: np.ndarray, neg_offset: float = 0.0) -> np.ndarray:
    """Combine a four-way model's log-probabilities for (A, B) and for (B, A).

    The (B, A) scores are mapped back to the (A, B) point of view and added, as in the
    SemEval system. The result is turned back into probabilities (a normalised geometric
    mean of the two readings). Because the same two readings serve both orders, the answer
    for (B, A) is always the mirror of the answer for (A, B).
    """
    s = logp_ab + logp_ba[:, REV]
    s[:, 3] += neg_offset
    return _softmax(s / 2.0)


def two_order_zeroshot(p_entail_ab: np.ndarray, p_entail_ba: np.ndarray) -> np.ndarray:
    """Map a three-way NLI model's entailment probability in both directions to four relations."""
    a, b = np.clip(p_entail_ab, 0.0, 1.0), np.clip(p_entail_ba, 0.0, 1.0)
    return np.stack([a * b, a * (1 - b), (1 - a) * b, (1 - a) * (1 - b)], axis=1)


def to_results(probs: np.ndarray) -> list[dict]:
    """One JSON-ready result per row of a probability matrix (columns in RELATIONS order)."""
    out = []
    for row in probs:
        k = int(row.argmax())
        out.append({
            "relation": RELATIONS[k],
            "label": TASK_LABELS[k],
            "confidence": round(float(row[k]), 4),
            "scores": {r: round(float(p), 4) for r, p in zip(RELATIONS, row)},
            "reverse": RELATIONS[REV[k]],
        })
    return out
