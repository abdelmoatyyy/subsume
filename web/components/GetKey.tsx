"use client";

import Link from "next/link";
import { useState } from "react";
import { saveKey } from "@/lib/client/key";

export function GetKey({ origin = "https://YOUR-DOMAIN" }: { origin?: string }) {
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, terms: agree }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
      setKey(body.key);
      saveKey(body.key);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (key) {
    const host = typeof window !== "undefined" ? window.location.origin : origin;
    const curl = `curl ${host}/api/v1/relate \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"a": "trail running shoes", "b": "running shoes"}'`;
    return (
      <div className="sheet issued">
        <div className="issued-head">
          <h3>Your key</h3>
          <p>It is shown only once. This browser remembers it for the mapping tool and your account page.</p>
        </div>
        <div className="keyline">
          <code>{key}</code>
          <button
            type="button"
            className="ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(key);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Copied" : "Copy key"}
          </button>
        </div>
        <pre><code>{curl}</code></pre>
        <p className="next">
          Next: <Link href="/map">map a catalog</Link> without writing code, or check usage on <Link href="/account">your account</Link>.
        </p>
      </div>
    );
  }

  return (
    <form className="sheet signup" onSubmit={submit}>
      <div className="row">
        <div className="field-block">
          <label htmlFor="email">Work email</label>
          <input id="email" type="email" required autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button className="pack" type="submit" disabled={busy || !email || !agree}>
          {busy ? "Issuing…" : "Get my free key"}
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          I accept the <Link href="/terms">terms of use</Link>. Free plan: 1,000 pairs a month, 20 requests a minute.
        </span>
      </label>
      {err && <p className="err" role="alert">{err}</p>}
    </form>
  );
}
