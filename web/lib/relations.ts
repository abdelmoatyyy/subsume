export const RELATIONS = ["same", "narrower", "broader", "unrelated"] as const;
export type Relation = (typeof RELATIONS)[number];

export const TASK_LABEL: Record<Relation, string> = {
  same: "EQUIVALENCE",
  narrower: "FORWARD_ENTAILMENT",
  broader: "BACKWARD_ENTAILMENT",
  unrelated: "NEGATIVE_OTHER",
};

export const MIRROR: Record<Relation, Relation> = {
  same: "same",
  narrower: "broader",
  broader: "narrower",
  unrelated: "unrelated",
};

export type Scores = Record<Relation, number>;

export interface RelateResult {
  relation: Relation;
  label: string;
  confidence: number;
  scores: Scores;
  reverse: Relation;
}

/** The answer for (B, A), given the answer for (A, B). */
export function mirror(r: RelateResult): RelateResult {
  const scores: Scores = {
    same: r.scores.same,
    narrower: r.scores.broader,
    broader: r.scores.narrower,
    unrelated: r.scores.unrelated,
  };
  return fromScores(scores);
}

export function fromScores(scores: Scores): RelateResult {
  let best: Relation = "same";
  for (const k of RELATIONS) if (scores[k] > scores[best]) best = k;
  return { relation: best, label: TASK_LABEL[best], confidence: scores[best], scores, reverse: MIRROR[best] };
}

/** Normalise a phrase for caching: trim, collapse spaces, lower-case. */
export function normalise(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

/** A sentence that reads the answer aloud. */
export function describe(a: string, b: string, relation: Relation): string {
  switch (relation) {
    case "same":
      return `"${a}" and "${b}" mean the same.`;
    case "narrower":
      return `"${a}" is narrower than "${b}": every ${a} is a ${b}.`;
    case "broader":
      return `"${a}" is broader than "${b}": every ${b} is a ${a}.`;
    default:
      return `"${a}" and "${b}" are not in a containment relation.`;
  }
}
