# Subsume inference service. Runs on Vercel's Container runtime, or unchanged on Cloud Run, Fly.io or Render.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    HF_HOME=/tmp/hf MODEL_DIR=/model PORT=80

WORKDIR /srv
COPY requirements.txt .
RUN pip install -r requirements.txt

# The model is baked into the image. MODEL_ID defaults to the public multilingual NLI model (zero-shot mode);
# set it to your fine-tuned model, e.g. your-org/subsume-mdeberta-v1. HF_TOKEN is only needed for a private model.
ARG MODEL_ID=MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7
ARG HF_TOKEN=
ENV MODEL_ID=${MODEL_ID}
COPY download_model.py .
RUN mkdir -p /model && HF_TOKEN=${HF_TOKEN} python download_model.py "${MODEL_ID}" /model

COPY app ./app
RUN useradd --create-home --uid 10001 app && chown -R app /srv /model
USER app

EXPOSE 80
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers 1"]
