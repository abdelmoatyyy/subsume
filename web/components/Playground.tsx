"use client";

import { useState } from "react";
import { PackingScene, type Stage } from "./PackingScene";
import type { Relation } from "@/lib/relations";

interface Answer {
  a: string;
  b: string;
  relation: Relation;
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

const STAMP: Record<Relation, { word: string; ink: "a" | "b" | "ink" }> = {
  same: { word: "Same box", ink: "ink" },
  narrower: { word: "A goes in B", ink: "a" },
  broader: { word: "B goes in A", ink: "b" },
  unrelated: { word: "Separate", ink: "ink" },
};

const clean = (s: string) => s.trim().replace(/\s+/g, " ");

function Verdict({ ans }: { ans: Answer }) {
  const A = <span className="ta">“{ans.a}”</span>;
  const B = <span className="tb">“{ans.b}”</span>;
  const line = {
    same: <>{A} and {B} mean the same: either can replace the other.</>,
    narrower: <>{A} is narrower than {B}: everything that is {A} is also {B}.</>,
    broader: <>{A} is broader than {B}: everything that is {B} is also {A}.</>,
    unrelated: <>{A} and {B} are unrelated: neither one contains the other.</>,
  }[ans.relation];
  return (
    <p className="verdict">
      {line}
      <small>
        Swap the boxes and the answer is “{ans.reverse}”.{" "}
        {ans.mode === "demo"
          ? "Answer from the official label in the DiCo-NLI development set; our SemEval system gets it right."
          : ans.mode === "finetuned"
            ? `Model: ${ans.model}.`
            : `Preview model (${ans.mode}): ${ans.model}.`}
      </small>
    </p>
  );
}

function SwapIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h14l-4-4" />
      <path d="M20 16H6l4 4" />
    </svg>
  );
}

export function Playground({ demo = false, demoExamples = [] }: { demo?: boolean; demoExamples?: [string, string][] }) {
  const examples = demo ? demoExamples : MODEL_EXAMPLES;
  const [a, setA] = useState(examples[3]?.[0] ?? examples[0][0]);
  const [b, setB] = useState(examples[3]?.[1] ?? examples[0][1]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [play, setPlay] = useState(0);
  const [stamped, setStamped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pack(x = a, y = b) {
    setBusy(true);
    setErr(null);
    setStamped(false);
    try {
      const res = await fetch("/api/playground", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ a: x, b: y }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
      setAnswer(body);
      setStage(body.relation);
      setPlay((n) => n + 1);
    } catch (e) {
      setAnswer(null);
      setStage("idle");
      setPlay((n) => n + 1);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const current = answer && answer.a === clean(a) && answer.b === clean(b) ? answer : null;
  const stamp = current && stamped ? STAMP[current.relation] : null;

  return (
    <>
      <div className="stage">
        <PackingScene stage={current ? stage : "idle"} playKey={play} a={clean(a)} b={clean(b)} onLanded={() => setStamped(true)} />
        {stamp && (
          <div key={play} className={`stamp land ${stamp.ink}`} aria-hidden="true">
            {stamp.word}
          </div>
        )}
      </div>

      <form
        className="labels"
        onSubmit={(e) => {
          e.preventDefault();
          void pack();
        }}
      >
        <div className="label a">
          <span className="tag" aria-hidden="true">A</span>
          <div className="field">
            <label htmlFor="term-a">Box A</label>
            <input id="term-a" value={a} maxLength={200} autoComplete="off" spellCheck={false} onChange={(e) => setA(e.target.value)} />
          </div>
        </div>
        <button
          type="button"
          className="swap"
          aria-label="Swap the boxes"
          title="Swap the boxes"
          onClick={() => {
            setA(b);
            setB(a);
            if (current) void pack(b, a);
          }}
        >
          <SwapIcon />
        </button>
        <div className="label b">
          <span className="tag" aria-hidden="true">B</span>
          <div className="field">
            <label htmlFor="term-b">Box B</label>
            <input id="term-b" value={b} maxLength={200} autoComplete="off" spellCheck={false} onChange={(e) => setB(e.target.value)} />
          </div>
        </div>
        <div className="actions" style={{ gridColumn: "1 / -1" }}>
          <button className="pack" type="submit" disabled={busy || !clean(a) || !clean(b)}>
            {busy ? "Packing…" : "Pack it"}
          </button>
          <div aria-live="polite">
            {err && <p className="err">{err}</p>}
            {current && <Verdict ans={current} />}
            {!current && !err && (
              <p className="verdict">
                <small>
                  {demo
                    ? "Pick a packing slip below, or type one of its pairs, and press Pack it. The narrower term drops into the broader one."
                    : "Type two terms and press Pack it. The narrower term drops into the broader one."}
                </small>
              </p>
            )}
          </div>
        </div>
      </form>

      <div className="slips">
        <span>{demo ? "Demo pairs" : "Try"}</span>
        {examples.map(([x, y]) => (
          <button
            key={x}
            type="button"
            className="slip"
            aria-pressed={clean(a) === x && clean(b) === y}
            onClick={() => {
              setA(x);
              setB(y);
              void pack(x, y);
            }}
          >
            <b>{x}</b> / <i>{y}</i>
          </button>
        ))}
      </div>
    </>
  );
}
