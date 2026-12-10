import type { Relation } from "@/lib/relations";

type C = { cx: number; cy: number; r: number };

/** Where the two circles sit for each relation: the answer drawn as an Euler diagram. */
const LAYOUT: Record<Relation | "idle", { a: C; b: C }> = {
  idle: { a: { cx: 125, cy: 120, r: 70 }, b: { cx: 235, cy: 120, r: 70 } },
  same: { a: { cx: 180, cy: 120, r: 78 }, b: { cx: 180, cy: 120, r: 86 } },
  narrower: { a: { cx: 160, cy: 135, r: 46 }, b: { cx: 180, cy: 120, r: 98 } },
  broader: { a: { cx: 180, cy: 120, r: 98 }, b: { cx: 160, cy: 135, r: 46 } },
  unrelated: { a: { cx: 95, cy: 120, r: 66 }, b: { cx: 265, cy: 120, r: 66 } },
};

export function Euler({ relation, a, b }: { relation: Relation | "idle"; a: string; b: string }) {
  const L = LAYOUT[relation];
  const label = (s: string) => (s.length > 22 ? `${s.slice(0, 21)}…` : s);
  return (
    <svg className="euler" viewBox="0 0 360 240" role="img" aria-label={`Diagram: A ${relation === "idle" ? "and B" : `is ${relation} than B`}`}>
      <circle style={{ cx: L.b.cx, cy: L.b.cy, r: L.b.r }} fill="var(--b)" fillOpacity="0.1" stroke="var(--b)" strokeWidth="2" strokeDasharray={relation === "same" ? "6 5" : undefined} />
      <circle style={{ cx: L.a.cx, cy: L.a.cy, r: L.a.r }} fill="var(--a)" fillOpacity="0.12" stroke="var(--a)" strokeWidth="2" />
      <text x="12" y="20" fontSize="13" fill="var(--a)" fontWeight="600">A</text>
      <text x="28" y="20" fontSize="13" fill="var(--muted)">{label(a)}</text>
      <text x="12" y="232" fontSize="13" fill="var(--b)" fontWeight="600">B</text>
      <text x="28" y="232" fontSize="13" fill="var(--muted)">{label(b)}</text>
    </svg>
  );
}
