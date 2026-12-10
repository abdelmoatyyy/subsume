"use client";

import { useEffect, useState } from "react";
import { savedKey, saveKey } from "@/lib/client/key";

interface View {
  email: string;
  plan: string;
  pairsUsed: number;
  pairsIncluded: number | null;
  requestsPerMinute: number;
  resets: string;
}

const fmt = (n: number) => n.toLocaleString("en-US");
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

export default function Account() {
  const [key, setKey] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);

  async function load(k = key) {
    setErr(null);
    const res = await fetch("/api/account", { headers: { authorization: `Bearer ${k.trim()}` } });
    const body = await res.json();
    if (!res.ok) {
      setView(null);
      setErr(body.error ?? `error ${res.status}`);
      return;
    }
    saveKey(k.trim());
    setView(body);
  }

  useEffect(() => {
    const k = savedKey();
    if (k) {
      setKey(k);
      void load(k);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function rotate() {
    const res = await fetch("/api/account/rotate", { method: "POST", headers: { authorization: `Bearer ${key.trim()}` } });
    const body = await res.json();
    setConfirming(false);
    if (!res.ok) return setErr(body.error ?? `error ${res.status}`);
    setFresh(body.key);
    setKey(body.key);
    saveKey(body.key);
  }

  const share = view && view.pairsIncluded ? Math.min(1, view.pairsUsed / view.pairsIncluded) : 0;

  return (
    <div className="wrap page">
      <h1>Your account</h1>
      <form
        className="sheet keyform"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <label htmlFor="key">API key</label>
        <div className="row">
          <input id="key" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk_…" autoComplete="off" spellCheck={false} />
          <button className="pack small" type="submit" disabled={!key.trim()}>Show usage</button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
      </form>

      {view && (
        <div className="sheet usage">
          <dl>
            <div><dt>Account</dt><dd>{view.email}</dd></div>
            <div><dt>Plan</dt><dd className="plan">{view.plan}</dd></div>
            <div><dt>Requests per minute</dt><dd className="num">{fmt(view.requestsPerMinute)}</dd></div>
            <div><dt>Allowance resets</dt><dd className="num">{view.resets}</dd></div>
          </dl>
          <div className="meter">
            <div className="meter-head">
              <span>Pairs scored this month</span>
              <span className="num">
                {fmt(view.pairsUsed)}
                {view.pairsIncluded ? ` of ${fmt(view.pairsIncluded)}` : ""}
              </span>
            </div>
            {view.pairsIncluded && (
              <div className="track" role="progressbar" aria-valuemin={0} aria-valuemax={view.pairsIncluded} aria-valuenow={view.pairsUsed} aria-label="Pairs used this month">
                <span style={{ width: `${share * 100}%` }} />
              </div>
            )}
          </div>
          <div className="rotate">
            {fresh ? (
              <p>
                New key: <code>{fresh}</code>. The old one no longer works; update your apps.
              </p>
            ) : confirming ? (
              <p>
                Replace this key? Every app that uses it stops working until you give it the new key.{" "}
                <button className="ghost danger" type="button" onClick={() => void rotate()}>Yes, replace it</button>{" "}
                <button className="ghost" type="button" onClick={() => setConfirming(false)}>Keep it</button>
              </p>
            ) : (
              <button className="ghost" type="button" onClick={() => setConfirming(true)}>Replace key</button>
            )}
          </div>
          {view.plan === "free" && (
            <p className="caption">
              Need more than 1,000 pairs a month? Paid plans are switched on by hand while billing is in beta:{" "}
              {CONTACT ? <a href={`mailto:${CONTACT}?subject=Subsume%20upgrade`}>write to {CONTACT}</a> : "contact the team"}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
