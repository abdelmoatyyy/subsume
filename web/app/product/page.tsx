import { GetKey } from "@/components/GetKey";
import { Playground } from "@/components/Playground";
import { DEMO_EXAMPLES, isDemo } from "@/lib/demo";

const curl = `curl https://YOUR-DOMAIN/api/v1/relate \\
  -H "Authorization: Bearer $SUBSUME_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"a": "from deep Mediterranean Sea",
       "b": "in Mediterranean"}'`;

const response = `{
  "relation": "narrower",
  "label": "FORWARD_ENTAILMENT",
  "reverse": "broader",
  "scores": { "same": 0, "narrower": 1,
              "broader": 0, "unrelated": 0 },
  "mode": "demo"
}`;

export default function Home() {
  const demo = isDemo();
  return (
    <>
      <section className="wrap table">
        <h1>Which one goes in the box?</h1>
        <p className="lede">
          Similarity search says two terms are close. Subsume says which way they point: the same, narrower, broader or
          unrelated. It works in English, Spanish and Basque, and swapping the terms always gives the mirrored answer.
        </p>
        <Playground demo={demo} demoExamples={DEMO_EXAMPLES.map((e) => [e.a, e.b] as [string, string])} />
      </section>

      <section className="band" id="start">
        <div className="wrap">
          <h2>Get a free key</h2>
          <p className="intro">
            Free for 1,000 pairs a month, with no card. Use the key in your code, or in the catalog sorter if you'd rather not write any.
          </p>
          <GetKey />
        </div>
      </section>

      <section className="band" id="uses">
        <div className="wrap">
          <h2>Where the direction matters</h2>
          <p className="intro">
            Get the direction wrong and a product lands in the wrong category, a search narrows when it should widen, or a
            junior candidate is matched to a senior job.
          </p>
          <div className="sheet">
            <table className="manifest">
              <thead>
                <tr><th>Job</th><th>Box A</th><th>Box B</th><th>Verdict</th><th>So you</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>Map supplier categories onto your taxonomy</td>
                  <td className="ta">women&apos;s trail running shoes</td>
                  <td className="tb">running shoes</td>
                  <td className="verdict-cell">A goes in B</td>
                  <td>file it under running shoes</td>
                </tr>
                <tr>
                  <td>Widen a search that found nothing</td>
                  <td className="ta">wireless earbuds</td>
                  <td className="tb">headphones</td>
                  <td className="verdict-cell">A goes in B</td>
                  <td>add headphones; never swap in a narrower term</td>
                </tr>
                <tr>
                  <td>Match a candidate to a job</td>
                  <td className="ta">Senior Python developer</td>
                  <td className="tb">Python developer</td>
                  <td className="verdict-cell">A goes in B</td>
                  <td>the candidate qualifies for the role</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="caption">Illustrative pairs. {demo ? "This demo answers only the ten packing slips above." : ""}</p>
        </div>
      </section>

      <section className="band" id="api">
        <div className="wrap">
          <h2>One pair per call, or a hundred</h2>
          <p className="intro">
            Send two terms; get the relation, a score for each of the four answers and the answer for the reverse order.
            Batches of up to 100 pairs and whole taxonomy mappings work the same way. See the <a href="/docs">API docs</a>.
          </p>
          <div className="sheet waybill">
            <pre><code>{curl}</code></pre>
            <pre><code>{response}</code></pre>
          </div>
          <p className="caption">
            {demo
              ? "This deployment is in demo mode: the endpoints are open, answer only the ten demo pairs, and the scores are 1 or 0."
              : "The scores in the response above are illustrative; the live model returns probabilities."}
          </p>
        </div>
      </section>

      <section className="band" id="pricing">
        <div className="wrap">
          <h2>Rates</h2>
          <p className="intro">
            Pay for the pairs you score; repeated pairs come back from the cache instantly. Everyone starts on Free. During the beta,
            paid plans are switched on by hand: ask from your account page.
          </p>
          <div className="sheet">
            <table className="manifest">
              <thead>
                <tr><th>Plan</th><th>Per month</th><th>Pairs included</th><th>Beyond that</th><th>Requests per minute</th></tr>
              </thead>
              <tbody>
                <tr><td className="verdict-cell">Free</td><td className="n">€0</td><td className="n">1,000</td><td>stops at the limit</td><td className="n">20</td></tr>
                <tr><td className="verdict-cell">Startup</td><td className="n">€49</td><td className="n">100,000</td><td className="n">€0.50 per 1,000</td><td className="n">60</td></tr>
                <tr><td className="verdict-cell">Business</td><td className="n">€499</td><td className="n">2,000,000</td><td className="n">€0.30 per 1,000</td><td className="n">600</td></tr>
                <tr><td className="verdict-cell">Enterprise</td><td>custom</td><td>custom</td><td>on-premise model, SLA</td><td>custom</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
