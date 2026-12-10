# Subsume

An API that tells you how two short terms relate: **same**, **narrower**, **broader** or **unrelated**. It gives the mirrored answer when you swap them, and it works in English, Spanish and Basque, including mixed pairs.

It is built on our system for SemEval-2027 Task 2 (DiCo-NLI): a multilingual NLI encoder fine-tuned jointly on all languages, with every pair in both directions, and decoded in both orders. That system reached 0.810 mean Weighted F1 on the official development set; mDeBERTa base on its own, the model served here, scored 0.801.

```
subsume/
├── vercel.json            one Vercel project, two services (the live service)
├── web/                   Next.js: playground, docs, /api gateway (public)
│   ├── app/               pages and API routes
│   ├── lib/               keys, limits, cache, model client, validation
│   ├── components/        playground and the 3D packing table (three.js)
│   ├── scripts/           create-key.ts
│   └── tests/             vitest
├── inference/             FastAPI model service (private, Docker)
│   ├── app/               API, model backends, two-order decoding
│   ├── training/          train_final.py: train and publish the production model
│   ├── tests/             pytest (offline, tiny models)
│   └── Dockerfile
├── DESIGN.md              visual system: the packing table
├── docker-compose.yml     run both locally
└── .github/workflows/     CI: tests, web build, image build
```

## How it fits together

```
browser / customer app ──HTTPS──> web (Next.js on Vercel, public)
                                   │  API key, rate limit, usage, cache  ──> Upstash Redis
                                   │  service binding INFERENCE_URL + SERVICE_TOKEN header
                                   ▼
                                 inference (FastAPI container on Vercel, private)
                                   │  scores (A, B) and (B, A) in one batch
                                   ▼
                                 model weights, baked in at build time from the Hugging Face Hub
```

The model service has two modes:

- **finetuned** is the four-way model you train with `inference/training/train_final.py`.
- **zeroshot** is the public multilingual NLI model. Its entailment probability in both directions is mapped to the four relations. It lets the site go live before the trained model is published. It is a preview and its accuracy has not been measured.

Running with `BACKEND=stub` uses a word-overlap rule. It needs no model and is only for development and tests.

## Run it locally

You need two terminals.

```bash
# 1. model service (stub backend: no download needed)
cd inference
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
BACKEND=stub SERVICE_TOKEN=devtoken uvicorn app.main:app --port 8000

# 2. web app
cd web
npm install
INFERENCE_URL=http://127.0.0.1:8000 SERVICE_TOKEN=devtoken DEV_API_KEY=sk_local_development_key_123 npm run dev
```

Open http://localhost:3000. Without Redis variables the gateway keeps keys, limits and the cache in memory, and `DEV_API_KEY` works as an API key:

```bash
curl -X POST localhost:3000/api/v1/relate -H "Authorization: Bearer sk_local_development_key_123" \
  -H "Content-Type: application/json" -d '{"a": "trail running shoes", "b": "running shoes"}'
```

To use the real model locally, leave out `BACKEND=stub`. The service then downloads `MODEL_ID` on first use, which is about 1 GB for mDeBERTa base.

With Docker, `docker compose up --build` does both steps.

## What customers get

- **A free key in seconds.** The product page (`/product`) issues a Free key (1,000 pairs a month) from an email address, with no card. Keys are stored only as hashes and shown once.
- **The API.** Relate one pair, a batch of 100 pairs, or a whole taxonomy mapping. Full reference at `/docs`.
- **The catalog sorter** at `/map`. Paste or upload terms and taxonomy nodes, sort them, and download the result as CSV. No code needed.
- **An account page** at `/account`. It shows usage against the plan and lets the customer replace a lost or leaked key; usage follows the account.
- **Terms of use** at `/terms`: a beta draft, to be reviewed before charging.

Paid plans are switched on by hand during the beta (set `plan` on the key record in Redis). Set `NEXT_PUBLIC_CONTACT_EMAIL` so the upgrade line links to you. Stripe billing is the next step.

## Deploy the live service on Vercel

`vercel.json` deploys both services. Keep the project's Root Directory at the repository root.

The project uses [Vercel Services](https://vercel.com/docs/services) and the [Container runtime](https://vercel.com/docs/functions/runtimes/container). Both are in beta. Vercel's Hobby plan is for non-commercial use only, so a business needs the Pro plan.

1. Push this folder to a GitHub repository. In Vercel, choose **Add New → Project**, import the repository and keep the root directory as the repository root. Vercel reads `vercel.json`:
   - It builds `web` with Next.js and `inference` from its Dockerfile.
   - It routes all public traffic to `web`.
   - It injects the private URL of `inference` into `web` as `INFERENCE_URL`.
2. **Storage → Marketplace → Upstash for Redis.** Create a database and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the code reads.
3. **Settings → Environment Variables:**
   - `SERVICE_TOKEN`: the output of `openssl rand -hex 32`.
   - `MODEL_ID`: optional. Leave it unset to serve the zero-shot preview; set it to your fine-tuned model once it is published.
   - `HF_TOKEN`: only if that model repository is private.
   - `MODEL_VERSION`: change it whenever the model changes, so old cached answers are not served.
   - `NEXT_PUBLIC_CONTACT_EMAIL`: where customers ask for a paid plan.
4. Deploy, then check `https://<your-domain>/api/health`. It should return `"ok": true`.
5. Customers now sign up on the product page (`/product`). To issue a key on a paid plan by hand:
   ```bash
   cd web && npx vercel link && npx vercel env pull .env.local
   set -a && . ./.env.local && set +a && npm run create-key -- customer@company.com startup
   ```

**Model weights and the container build.** The Dockerfile downloads the model into the image, using its `MODEL_ID` build argument, so a cold start doesn't wait for the network. If you set a different `MODEL_ID` as a project variable, the service notices that the baked model is not the one asked for and downloads the right one on first use. To bake your own model in, change the `ARG MODEL_ID=` default in `inference/Dockerfile`.

**Other hosts.** The same `inference` image runs unchanged on Google Cloud Run, Fly.io or Render. Deploy it there, remove the `inference` service and its binding from `vercel.json`, and set `INFERENCE_URL` on the web project by hand.

## Demo-only deployment (no model)

If you only want the landing page with ten hard-coded answers, set the Vercel project's **Root Directory** to `web` and deploy. With no model service configured, the site switches to demo mode by itself: it answers ten labelled pairs from the DiCo-NLI development set, the endpoints are open, and the catalog sorter is disabled.

## Train and publish the production model

Run this on a free Kaggle or Colab GPU:

```bash
git clone https://github.com/ilopezgazpio/SemEval-2027-Task-2-DiCo-NLI task
pip install -r inference/training/requirements.txt
export HF_TOKEN=...   # write access
python inference/training/train_final.py --data task/final_data --out subsume-mdeberta-v1 \
    --push your-org/subsume-mdeberta-v1
```

The script uses the same recipe as the paper:

- multilingual views;
- each pair plus its reversed copy in every batch;
- NEG weight 0.5;
- 4 epochs.

It prints the development Weighted F1 of the four tracks. Publish the model only if the mean is close to the 0.801 we measured for this model. Then set `MODEL_ID=your-org/subsume-mdeberta-v1` and `MODEL_VERSION=v2` in Vercel and redeploy.

To retrain with customer corrections, export the `feedback` list from Redis and keep only entries with `consent: true`. Write them as a CSV with columns `a,b,label`, where label is the task label such as `FORWARD_ENTAILMENT`, and pass it with `--extra`.

## Pitch game

`web/public/pitch/index.html` is the investor pitch played as a game: ten rounds of real DiCo-NLI development pairs, each answer unsealing one pitch slide. It is the site's home page: `/` serves it (a rewrite in `web/next.config.ts`), and its "Try the product" button leads to the product landing page at `/product` (sign-up, playground, pricing). It is one self-contained file, so it also opens straight from disk in a browser. Fill in the two blanks on slide 10 (design partners and funding) before showing it.

## API

| Method and path | Body | Limit |
| --- | --- | --- |
| `POST /api/v1/relate` | `{a, b}` | phrases of 1 to 200 characters |
| `POST /api/v1/relate/batch` | `{pairs: [{a, b}]}` | 100 pairs |
| `POST /api/v1/map` | `{terms, taxonomy, top?}` | 2,000 term × node pairs |
| `POST /api/v1/feedback` | `{a, b, expected, consent?}` | |
| `POST /api/playground` | `{a, b}` | no key; 10 per minute per IP |
| `POST /api/signup` | `{email, terms: true}` | 3 per minute per IP; one account per email |
| `GET /api/account` | (key) | |
| `POST /api/account/rotate` | (key) | |
| `GET /api/health` | | |

Authenticate with `Authorization: Bearer <key>`. The full reference is at `/docs` on the running site.

## Tests

```bash
cd web && npm test && npm run build        # 12 unit tests + production build
cd inference && pytest -q                  # 9 tests with tiny offline models
```

CI runs both, and also builds the Docker image, on every push and pull request.

**What was verified before hand-over:**

- Both test suites pass.
- The web app builds.
- Both services were run together locally and every endpoint was exercised: keys, rate limits, cache, validation, map, feedback, and the token check on the model service.
- The training script was run end to end with a tiny model.

**Not yet verified:**

- A real deployment on Vercel.
- A Docker image build. The sandbox used here could not reach Docker Hub; the CI job builds the image.
- The accuracy of the zero-shot preview mode.
