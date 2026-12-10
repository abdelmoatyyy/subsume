import type { Metadata } from "next";
import { DEMO_EXAMPLES, isDemo } from "@/lib/demo";

export const metadata: Metadata = { title: "Subsume API docs" };

const relate = `POST /api/v1/relate
Authorization: Bearer sk_...
Content-Type: application/json

{"a": "trail running shoes", "b": "running shoes"}`;

const batch = `POST /api/v1/relate/batch
{"pairs": [{"a": "headphones", "b": "wireless earbuds"},
           {"a": "misiles balísticos", "b": "missiles"}]}`;

const map = `POST /api/v1/map
{"terms": ["women's trail running shoes", "bluetooth earbuds"],
 "taxonomy": ["footwear", "running shoes", "headphones", "kitchen"],
 "top": 3}

-> (illustrative values)
   {"mapping": [{"term": "women's trail running shoes",
                 "best": {"node": "running shoes", "relation": "narrower", "contained": 0.93},
                 "candidates": [...]}, ...]}`;

const feedback = `POST /api/v1/feedback
{"a": "opens", "b": "begins operation", "expected": "unrelated", "consent": true}`;

export default function Docs() {
  return (
    <div className="wrap doc"><div className="sheet">
      <h1>API docs</h1>
      <p>
        Every endpoint takes and returns JSON. Authenticate with <code>Authorization: Bearer &lt;key&gt;</code>. Each phrase
        is 1 to 200 characters; spaces are normalised.
      </p>

      {isDemo() && (
        <>
          <h2>Demo mode</h2>
          <p>
            This deployment runs without a model. It answers only these ten pairs, in either order, using the official labels
            of the DiCo-NLI development set. No API key is needed; any other pair returns status 422. Scores are 1 for the
            labelled relation and 0 for the others.
          </p>
          <table className="manifest">
            <thead><tr><th>A</th><th>B</th><th>language</th><th>relation</th></tr></thead>
            <tbody>
              {DEMO_EXAMPLES.map((e) => (
                <tr key={e.source}><td>{e.a}</td><td>{e.b}</td><td>{e.langs}</td><td className="n">{e.relation}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2>Relations</h2>
      <table className="manifest">
        <thead><tr><th>relation</th><th>meaning for (A, B)</th><th>task label</th></tr></thead>
        <tbody>
          <tr><td className="n">same</td><td>A and B mean the same</td><td className="n">EQUIVALENCE</td></tr>
          <tr><td className="n">narrower</td><td>every A is a B</td><td className="n">FORWARD_ENTAILMENT</td></tr>
          <tr><td className="n">broader</td><td>every B is an A</td><td className="n">BACKWARD_ENTAILMENT</td></tr>
          <tr><td className="n">unrelated</td><td>neither contains the other</td><td className="n">NEGATIVE_OTHER</td></tr>
        </tbody>
      </table>
      <p>
        <code>reverse</code> is the answer for (B, A). It always mirrors <code>relation</code>, because both orders are
        scored together. <code>scores</code> sum to 1. <code>mode</code> is <code>finetuned</code> for the trained model and{" "}
        <code>zeroshot</code> for the preview model used before it is published.
      </p>

      <h2>Endpoints</h2>
      <h3>POST /api/v1/relate</h3>
      <p>One pair. Counts as 1 pair.</p>
      <pre className="code"><code>{relate}</code></pre>
      <h3>POST /api/v1/relate/batch</h3>
      <p>Up to 100 pairs. Results come back in the same order. Counts as one pair per item.</p>
      <pre className="code"><code>{batch}</code></pre>
      <h3>POST /api/v1/map</h3>
      <p>
        Scores every term against every taxonomy node (at most 2,000 pairs per call) and ranks the nodes by how likely the
        term falls under them (<code>contained</code> = same + narrower). <code>best</code> is the top node when that
        probability is at least 0.5, otherwise <code>null</code>.
      </p>
      <pre className="code"><code>{map}</code></pre>
      <h3>POST /api/v1/feedback</h3>
      <p>Report a wrong answer. With <code>consent: true</code> the pair may be used to retrain the model. Free of charge.</p>
      <pre className="code"><code>{feedback}</code></pre>
      <h3>POST /api/signup</h3>
      <p>
        Body <code>{"{"}&quot;email&quot;: &quot;you@company.com&quot;, &quot;terms&quot;: true{"}"}</code>. Opens a Free account and returns its key
        once. One account per email; a second sign-up returns 409.
      </p>
      <h3>GET /api/account</h3>
      <p>With your key: plan, pairs scored this month, the monthly allowance and when it resets.</p>
      <h3>POST /api/account/rotate</h3>
      <p>With your key: returns a new key. The old key stops working at once; monthly usage carries over.</p>
      <h3>GET /api/health</h3>
      <p>Status of the gateway, the store and the model service. No key needed.</p>

      <h2>Limits and errors</h2>
      <table className="manifest">
        <thead><tr><th>status</th><th>meaning</th></tr></thead>
        <tbody>
          <tr><td className="n">401</td><td>missing or invalid API key</td></tr>
          <tr><td className="n">402</td><td>monthly allowance used up (Free plan)</td></tr>
          <tr><td className="n">422</td><td>invalid body; the message names the field</td></tr>
          <tr><td className="n">429</td><td>too many requests this minute; see <code>retry-after</code></td></tr>
          <tr><td className="n">502</td><td>the model service is unavailable; retry shortly</td></tr>
        </tbody>
      </table>
      <p>
        Every response carries <code>x-ratelimit-limit</code>, <code>x-ratelimit-remaining</code> and{" "}
        <code>x-ratelimit-reset</code> (seconds).
      </p>
    </div></div>
  );
}
