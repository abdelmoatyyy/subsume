"""Subsume inference service: scores phrase pairs. Private; only the web gateway calls it."""
from __future__ import annotations

import hmac
import os
import time

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from .decode import to_results
from .model import get_backend

MAX_PAIRS = int(os.environ.get("MAX_PAIRS", "2048"))
MAX_CHARS = 200

app = FastAPI(title="Subsume inference", version="1.0.0", docs_url=None, redoc_url=None)


class Pair(BaseModel):
    a: str = Field(min_length=1, max_length=MAX_CHARS)
    b: str = Field(min_length=1, max_length=MAX_CHARS)

    @field_validator("a", "b")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("phrase is empty")
        return v


class RelateRequest(BaseModel):
    pairs: list[Pair] = Field(min_length=1, max_length=MAX_PAIRS)


def check_token(token: str | None) -> None:
    expected = os.environ.get("SERVICE_TOKEN", "")
    if not expected:
        if os.environ.get("DEV_MODE") == "1":
            return
        raise HTTPException(503, "SERVICE_TOKEN is not configured")
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(401, "invalid service token")


@app.get("/health")
def health():
    """Liveness, plus which model is loaded. Loading happens on the first scoring call or on /warmup."""
    from . import model as m
    b = m._backend
    return {"status": "ok", "loaded": b is not None, "model": getattr(b, "name", None), "mode": getattr(b, "mode", None)}


@app.post("/warmup")
def warmup(x_service_token: str | None = Header(default=None)):
    check_token(x_service_token)
    t = time.time()
    b = get_backend()
    b.score([("running shoes", "shoes")])
    return {"model": b.name, "mode": b.mode, "seconds": round(time.time() - t, 2)}


@app.post("/v1/relate")
def relate(req: RelateRequest, x_service_token: str | None = Header(default=None)):
    check_token(x_service_token)
    b = get_backend()
    t = time.time()
    probs = b.score([(p.a, p.b) for p in req.pairs])
    return {"model": b.name, "mode": b.mode, "ms": round((time.time() - t) * 1000), "results": to_results(probs)}
