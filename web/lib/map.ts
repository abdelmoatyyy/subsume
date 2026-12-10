import type { RelateResult } from "./relations";

export interface MapCandidate {
  node: string;
  relation: string;
  /** probability that the term falls under the node: same + narrower */
  contained: number;
}

export interface MapRow {
  term: string;
  best: MapCandidate | null;
  candidates: MapCandidate[];
}

/**
 * For each term, rank taxonomy nodes by how likely the term falls under them.
 * `results` holds one result per (term, node) pair, terms outer, nodes inner.
 */
export function rankMapping(terms: string[], taxonomy: string[], results: RelateResult[], top = 3, threshold = 0.5): MapRow[] {
  return terms.map((term, t) => {
    const cands = taxonomy
      .map((node, n) => {
        const r = results[t * taxonomy.length + n];
        return { node, relation: r.relation, contained: Math.round((r.scores.same + r.scores.narrower) * 1e4) / 1e4 };
      })
      .sort((x, y) => y.contained - x.contained)
      .slice(0, top);
    const best = cands[0] && cands[0].contained >= threshold ? cands[0] : null;
    return { term, best, candidates: cands };
  });
}
