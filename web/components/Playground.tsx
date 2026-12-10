"use client";

import { useState } from "react";
import { Euler } from "./Euler";
import { RELATIONS, type Relation } from "@/lib/relations";

interface Answer {
  a: string;
  b: string;
  relation: Relation;
  confidence: number;
  scores: Record<Relation, number>;
  reverse: Relation;
  model: string;
  mode: string;
}

const MODEL_EXAMPLES: [string, string][] = [
  ["trail running shoes", "running shoes"],
  ["headphones", "wireless earbuds"],
  ["misiles balísticos", "ballistic missiles"],
  ["Senior Python developer", "Python developer"],
  ["opens", "begins operation"],
];

const VERB: Record<Relation, string> = {
  same: "means the same as",
  narrower: "is narrower than",
  broader: "is broader than",
  unrelated: "and",
};

const EXPLAIN: Record<Relation, (a: string, b: string) => string> = {
  same: () => "Either term can replace the other.",
  narrower: (a, b) => `Everything that is “${a}” is also “${b}”, so it belongs under that category.`,
  broader: (a, b) => `Everything that is “${b}” is also “${a}”, so “${b}” belongs under it.`,
  unrelated: () => "Neither term contains the other.",
};

export function Playground({ demo = false, demoExamples = [] }: { demo?: boolean; demoExamples?: [string, string][] }) {
  const EXAMPLES = demo ? demoExamples : MODEL_EXAMPLES;
  const [a, setA] = useState(EXAMPLES[0][0]);
  const [b, setB] = useState(EXAMPLES[0][1]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fix, setFix] = useState<Relation>("same");
  const [sent, setSent] = useState(false);

  async function relate(x = a, y = b) {
    setBusy(true);
    setErr(null);
    setSent(false);
    try {
      const res = await fetch("/api/playground", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ a: x, b: y }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
      setAnswer(body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendFix() {
    if (!answer) return;
    const res = await fetch("/api/playground/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ a: answer.a, b: answer.b, expected: fix, consent: true }),
    });
    setSent(res.ok);
  }

  const shown = answer && answer.a === a.trim().replace(/\s+/g, " ") && answer.b === b.trim().replace(/\s+/g, " ") ? answer : null;

  return (
    <div className="play">
      <form
        className="inputs"
        onSubmit={(e) => {
          e.preventDefault();
          void relate();
        }}
      >
        <div className="field a">
          <label htmlFor="pa">Term A</label>
          <input id="pa" value={a} maxLength={200} onChange={(e) => setA(e.target.value)} autoComplete="off" />
        </div>
        <button type="button" className="swap" aria-label="Swap A and B" title="Swap A and B" onClick={() => { setA(b); setB(a); if (answer) void relate(b, a); }}>
          ⇄
        </button>
        <div className="field b">
          <label htmlFor="pb">Term B</label>
          <input id="pb" value={b} maxLength={200} onChange={(e) => setB(e.target.value)} autoComplete="off" />
        </div>
        <button className="go" type="submit" disabled={busy || !a.trim() || !b.trim()}>
          {busy ? "Relating…" : "Relate"}
        </button>
      </form>

      <div className="examples">
        <span>{demo ? "Demo pairs:" : "Try:"}</span>
        {EXAMPLES.map(([x, y]) => (
          <button key={x} type="button" onClick={() => { setA(x); setB(y); void relate(x, y); }}>
            {x} / {y}
          </button>
        ))}
      </div>

      <div className="result" aria-live="polite">
        <Euler relation={shown?.relation ?? "idle"} a={a} b={b} />
        <div>
          {err && <p className="err">{err}</p>}
          {!shown && !err && (
            <p className="sub">
              {demo
                ? "This demo answers the ten pairs above, in either order. Pick one, or swap A and B to see the mirrored answer."
                : "Type two terms and press Relate. The diagram shows which one contains the other."}
            </p>
          )}
          {shown && (
            <>
              <p className="verdict">
                <span className="pa">{shown.a}</span> {VERB[shown.relation]} <span className="pb">{shown.b}</span>
                {shown.relation === "unrelated" ? " are unrelated" : ""}
              </p>
              <p className="sub">
                {EXPLAIN[shown.relation](shown.a, shown.b)} Asked the other way round, the answer is “{shown.reverse}”.
              </p>
              {shown.mode !== "demo" && (<ul className="bars">
                {RELATIONS.map((r) => (
                  <li key={r} className={r === shown.relation ? "top" : undefined}>
                    <span>{r}</span>
                    <span className="track"><span className="fill" style={{ width: `${Math.round(shown.scores[r] * 100)}%`, display: "block" }} /></span>
                    <span className="num">{shown.scores[r].toFixed(2)}</span>
                  </li>
                ))}
              </ul>)}
              <div className="meta">
                {shown.mode === "demo" ? (
                  <span>Answer taken from the official label in the DiCo-NLI development set. Our SemEval system predicts it correctly.</span>
                ) : (
                  <>
                    <span className={`badge ${shown.mode === "finetuned" ? "" : "preview"}`}>
                      {shown.mode === "finetuned" ? "fine-tuned model" : shown.mode === "zeroshot" ? "zero-shot preview model" : `${shown.mode} model`}
                    </span>
                    <span>{shown.model}</span>
                  </>
                )}
              </div>
              {shown.mode !== "demo" && <div className="fix">
                {sent ? (
                  <span>Thanks, your correction was saved.</span>
                ) : (
                  <>
                    <span>Wrong answer? The right one is</span>
                    <select value={fix} onChange={(e) => setFix(e.target.value as Relation)} aria-label="Correct relation">
                      {RELATIONS.filter((r) => r !== shown.relation).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => void sendFix()}>Send correction</button>
                  </>
                )}
              </div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
