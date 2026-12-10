"use client";

import { useEffect, useMemo, useState } from "react";
import { savedKey, saveKey } from "@/lib/client/key";

interface Candidate {
  node: string;
  relation: string;
  contained: number;
}
interface Row {
  term: string;
  best: Candidate | null;
  candidates: Candidate[];
}

const MAX_PAIRS = 2000;
const lines = (s: string) => [...new Set(s.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean))];

/** First column of a CSV or plain text file, header row skipped when it looks like one. */
function firstColumn(text: string): string {
  const rows = text.split(/\r?\n/).map((r) => {
    const m = r.match(/^\s*"((?:[^"]|"")*)"|^([^,;\t]*)/);
    return (m?.[1]?.replace(/""/g, '"') ?? m?.[2] ?? "").trim();
  });
  if (rows.length > 1 && /^(term|terms|category|categories|node|name|label)s?$/i.test(rows[0])) rows.shift();
  return rows.filter(Boolean).join("\n");
}

function toCsv(rows: Row[]) {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const head = "term,best_node,relation,contained,second_node,second_contained";
  return [head, ...rows.map((r) => [q(r.term), q(r.best?.node ?? ""), r.best?.relation ?? "", r.best?.contained ?? "", q(r.candidates[1]?.node ?? ""), r.candidates[1]?.contained ?? ""].join(","))].join("\n");
}

export function MapTool({ demo }: { demo: boolean }) {
  const [key, setKey] = useState("");
  const [terms, setTerms] = useState("women's trail running shoes\nbluetooth earbuds\nstainless steel frying pan\nkids' rain boots");
  const [taxonomy, setTaxonomy] = useState("footwear\nrunning shoes\nboots\nheadphones\ncookware\ntoys");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [meta, setMeta] = useState<{ model: string; mode: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => setKey(savedKey()), []);

  const t = useMemo(() => lines(terms), [terms]);
  const n = useMemo(() => lines(taxonomy), [taxonomy]);
  const pairs = t.length * n.length;

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/map", {
        method: "POST",
        headers: { "content-type": "application/json", ...(key.trim() ? { authorization: `Bearer ${key.trim()}` } : {}) },
        body: JSON.stringify({ terms: t, taxonomy: n, top: 3 }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
      if (key.trim()) saveKey(key.trim());
      setRows(body.mapping);
      setMeta({ model: body.model, mode: body.mode });
    } catch (e) {
      setRows(null);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const load = (set: (s: string) => void) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) set(firstColumn(await f.text()));
    e.target.value = "";
  };

  const download = () => {
    if (!rows) return;
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "subsume-mapping.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {demo && (
        <p className="notice" role="status">
          This deployment runs in demo mode without the model, so the mapping tool cannot score new pairs here. Connect the
          model service to use it.
        </p>
      )}
      <form className="maptool" onSubmit={run}>
        <div className="sheet col">
          <div className="col-head">
            <label htmlFor="terms">Terms to place</label>
            <label className="file">
              Load CSV
              <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={load(setTerms)} />
            </label>
          </div>
          <textarea id="terms" value={terms} onChange={(e) => setTerms(e.target.value)} rows={9} spellCheck={false} />
          <p className="hint num">{t.length} terms, one per line</p>
        </div>
        <div className="sheet col">
          <div className="col-head">
            <label htmlFor="taxonomy">Your taxonomy nodes</label>
            <label className="file">
              Load CSV
              <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={load(setTaxonomy)} />
            </label>
          </div>
          <textarea id="taxonomy" value={taxonomy} onChange={(e) => setTaxonomy(e.target.value)} rows={9} spellCheck={false} />
          <p className="hint num">{n.length} nodes, one per line</p>
        </div>
        <div className="runbar">
          <div className="field-block">
            <label htmlFor="mapkey">API key</label>
            <input id="mapkey" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk_…  (get one free on the home page)" autoComplete="off" spellCheck={false} />
          </div>
          <p className={`num pairs ${pairs > MAX_PAIRS ? "over" : ""}`}>
            {pairs.toLocaleString("en-US")} pairs{pairs > MAX_PAIRS ? ` (limit ${MAX_PAIRS.toLocaleString("en-US")} per run)` : ""}
          </p>
          <button className="pack" type="submit" disabled={busy || demo || !t.length || !n.length || pairs > MAX_PAIRS || !key.trim()}>
            {busy ? "Sorting…" : "Sort the catalog"}
          </button>
        </div>
      </form>
      {err && <p className="err" role="alert">{err}</p>}

      {rows && (
        <div className="results">
          <div className="results-head">
            <h2>Sorted</h2>
            <button className="ghost" type="button" onClick={download}>Download CSV</button>
          </div>
          <div className="sheet">
            <table className="manifest">
              <thead>
                <tr><th>Term</th><th>Goes in</th><th>How sure</th><th>Runner-up</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.term}>
                    <td className="ta">{r.term}</td>
                    <td className="tb">{r.best ? r.best.node : <span className="muted">no node contains it</span>}</td>
                    <td className="num">{r.best ? `${Math.round(r.best.contained * 100)}%` : "–"}</td>
                    <td>{r.candidates[1] ? `${r.candidates[1].node} (${Math.round(r.candidates[1].contained * 100)}%)` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta && <p className="caption">Scored by {meta.mode === "finetuned" ? "the fine-tuned model" : `the ${meta.mode} model`} ({meta.model}). “How sure” is the probability that the term falls under the node.</p>}
        </div>
      )}
    </>
  );
}
