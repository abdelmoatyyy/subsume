import { Playground } from "@/components/Playground";
import { DEMO_EXAMPLES, isDemo } from "@/lib/demo";

function Glyph({ kind }: { kind: "inside" | "add" | "match" }) {
  const big = <circle cx="40" cy="30" r="26" fill="none" stroke="var(--b)" strokeWidth="2" />;
  return (
    <svg width="80" height="60" viewBox="0 0 80 60" aria-hidden="true">
      {big}
      {kind === "inside" && <circle cx="34" cy="34" r="12" fill="var(--a)" fillOpacity="0.85" />}
      {kind === "add" && <circle cx="40" cy="30" r="12" fill="none" stroke="var(--a)" strokeWidth="2" strokeDasharray="4 3" />}
      {kind === "match" && <circle cx="46" cy="27" r="14" fill="var(--a)" fillOpacity="0.25" stroke="var(--a)" strokeWidth="2" />}
    </svg>
  );
}

const curl = `curl https://YOUR-DOMAIN/api/v1/relate \\
  -H "Authorization: Bearer $SUBSUME_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"a": "trail running shoes", "b": "running shoes"}'`;

const response = `{
  "a": "trail running shoes",
  "b": "running shoes",
  "relation": "narrower",
  "label": "FORWARD_ENTAILMENT",
  "confidence": 0.91,
  "scores": { "same": 0.05, "narrower": 0.91,
              "broader": 0.01, "unrelated": 0.03 },
  "reverse": "broader",
  "model": "subsume-mdeberta-v1",
  "mode": "finetuned"
}`;

export default function Home() {
  return (
    <>
      <section className="wrap hero">
        <h1>Which term contains the other?</h1>
        <p className="lead">
          Similarity search tells you two terms are close. Subsume tells you which way they point: the same,
          narrower, broader or unrelated, in English, Spanish and Basque, and the same answer whichever order you ask in.
        </p>
        <Playground demo={isDemo()} demoExamples={DEMO_EXAMPLES.map((e) => [e.a, e.b] as [string, string])} />
      </section>

      <section className="band" id="uses">
        <div className="wrap">
          <h2>Where direction matters</h2>
          <p>A wrong direction puts a product in the wrong category, narrows a search that should widen, or matches a junior candidate to a senior role.</p>
          <div className="uses">
            <div>
              <Glyph kind="inside" />
              <h3>Catalog and taxonomy mapping</h3>
              <p>Place each supplier category under the most specific node of your taxonomy that contains it.</p>
              <div className="pair">women&apos;s trail shoes → running shoes</div>
            </div>
            <div>
              <Glyph kind="add" />
              <h3>Safe query broadening</h3>
              <p>When a search returns nothing, add broader terms only. Never swap in a narrower one.</p>
              <div className="pair">wireless earbuds → headphones</div>
            </div>
            <div>
              <Glyph kind="match" />
              <h3>Skills and job titles</h3>
              <p>A candidate qualifies when their title is the same as, or narrower than, the role asked for.</p>
              <div className="pair">senior python developer → python developer</div>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="api">
        <div className="wrap">
          <h2>One call per pair, or a hundred</h2>
          <p>
            Send two terms, get the relation, a score for each of the four answers, and the answer for the reverse order.
            Batches of up to 100 pairs and whole taxonomy mappings use the same key. See the <a href="/docs">API docs</a>.
          </p>
          <div className="cols">
            <pre className="code"><code>{curl}</code></pre>
            <pre className="code"><code>{response}</code></pre>
          </div>
          <p className="sub" style={{ marginTop: 12 }}>The response shows the format; the numbers in it are illustrative.</p>
        </div>
      </section>

      <section className="band" id="pricing">
        <div className="wrap">
          <h2>Pricing</h2>
          <p>Pay for the pairs you score. Cached repeats count too, but are answered instantly.</p>
          <table className="plain">
            <thead>
              <tr><th>Plan</th><th>Per month</th><th>Pairs included</th><th>Beyond that</th><th>Requests per minute</th></tr>
            </thead>
            <tbody>
              <tr><td>Free</td><td className="n">€0</td><td className="n">1,000</td><td>stops at the limit</td><td className="n">20</td></tr>
              <tr><td>Startup</td><td className="n">€49</td><td className="n">100,000</td><td className="n">€0.50 / 1,000</td><td className="n">60</td></tr>
              <tr><td>Business</td><td className="n">€499</td><td className="n">2,000,000</td><td className="n">€0.30 / 1,000</td><td className="n">600</td></tr>
              <tr><td>Enterprise</td><td>custom</td><td>custom</td><td>on-premise model, SLA</td><td>custom</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
