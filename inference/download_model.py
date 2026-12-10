"""Download the model into the image at build time, so a cold start does not wait for the network.

Usage: python download_model.py MODEL_ID TARGET_DIR   (HF_TOKEN in the environment for a private model)
Skips quietly when the download fails; the service then downloads the model on first use instead.
"""
import os
import sys

from huggingface_hub import HfApi, snapshot_download

model_id, target = sys.argv[1], sys.argv[2]
token = os.environ.get("HF_TOKEN") or None
try:
    files = HfApi().list_repo_files(model_id, token=token)
    weights = ["*.safetensors"] if any(f.endswith(".safetensors") for f in files) else ["pytorch_model.bin"]
    snapshot_download(model_id, local_dir=target, token=token,
                      allow_patterns=["*.json", "*.model", "*.txt", "tokenizer*", "spm*", *weights])
    open(os.path.join(target, ".model_id"), "w").write(model_id)  # which model is baked in
    print(f"downloaded {model_id} to {target}")
except Exception as e:  # noqa: BLE001 - the build must not fail because of the network
    print(f"could not download {model_id} at build time ({e}); it will be downloaded at start-up", file=sys.stderr)
