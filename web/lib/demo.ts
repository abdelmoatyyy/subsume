import { fromScores, mirror, normalise, type Relation, type RelateResult, type Scores } from "./relations";
import type { Pair } from "./schema";

/**
 * Demo mode: no model service. The site answers only these ten pairs, from the official labels of the
 * SemEval-2027 Task 2 (DiCo-NLI) development set. Our SemEval system predicted every one of them correctly.
 */
export interface DemoExample {
  a: string;
  b: string;
  langs: string;
  relation: Relation;
  /** instance id in the official development data */
  source: string;
}

export const DEMO_EXAMPLES: DemoExample[] = [
  { a: "A youthful male child", b: "A young boy", langs: "en", relation: "same", source: "dico_phrasis_0000726__en-en" },
  { a: "in the pool", b: "inside a swimming pool", langs: "en", relation: "same", source: "dico_phrasis_0000731__en-en" },
  { a: "Microsoft Office", b: "la suite de software de productividad de Microsoft", langs: "en–es", relation: "same", source: "dico_phrasis_0000712__en-es" },
  { a: "from deep Mediterranean Sea", b: "in Mediterranean", langs: "en", relation: "narrower", source: "dico_phrasis_0001324__en-en" },
  { a: "Todos los corredores del Maratón de Londres", b: "Maratón de Londres", langs: "es", relation: "narrower", source: "dico_phrasis_0001346__es-es" },
  { a: "AEBetako Ekialdeko Kostaldera", b: "Ekialdeko Kostaldera", langs: "eu", relation: "narrower", source: "dico_phrasis_0001352__eu-eu" },
  { a: "anti-protest law", b: "anti-protest laws", langs: "en", relation: "broader", source: "dico_phrasis_0000004__en-en" },
  { a: "su visita a un santuario", b: "su visita a un santuario de guerra", langs: "es", relation: "broader", source: "dico_phrasis_0000002__es-es" },
  { a: "on the grass", b: "by a tree", langs: "en", relation: "unrelated", source: "dico_phrasis_0002044__en-en" },
  { a: "fuera del agua", b: "a través del agua", langs: "es", relation: "unrelated", source: "dico_phrasis_0001952__es-es" },
];

export const DEMO_MODEL = { model: "DiCo-NLI development labels (demo)", mode: "demo" };

/** Demo mode is on when DEMO_MODE=1, or when no model service is configured. */
export const isDemo = () => process.env.DEMO_MODE === "1" || !process.env.INFERENCE_URL;

const oneHot = (r: Relation): Scores => ({ same: 0, narrower: 0, broader: 0, unrelated: 0, [r]: 1 });

/** The labelled answer for a pair in either order, or null if the pair is not one of the ten. */
export function demoAnswer(p: Pair): RelateResult | null {
  const a = normalise(p.a), b = normalise(p.b);
  for (const ex of DEMO_EXAMPLES) {
    const r = fromScores(oneHot(ex.relation));
    if (normalise(ex.a) === a && normalise(ex.b) === b) return r;
    if (normalise(ex.a) === b && normalise(ex.b) === a) return mirror(r);
  }
  return null;
}

export class NotInDemo extends Error {
  constructor(public pair: Pair) {
    super(`"${pair.a}" / "${pair.b}" is not one of the demo pairs`);
  }
}
