import { z } from "zod";
import { RELATIONS } from "./relations";

export const MAX_CHARS = 200;
export const MAX_BATCH = 100;
export const MAX_MAP_PAIRS = 2_000;

const phrase = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "phrase is empty").max(MAX_CHARS, `phrase is longer than ${MAX_CHARS} characters`));

export const pairSchema = z.object({ a: phrase, b: phrase });
export const batchSchema = z.object({ pairs: z.array(pairSchema).min(1).max(MAX_BATCH) });
export const mapSchema = z
  .object({
    terms: z.array(phrase).min(1).max(100),
    taxonomy: z.array(phrase).min(1).max(500),
    top: z.number().int().min(1).max(10).default(3),
  })
  .refine((m) => m.terms.length * m.taxonomy.length <= MAX_MAP_PAIRS, {
    message: `terms x taxonomy must be at most ${MAX_MAP_PAIRS} pairs`,
  });
export const feedbackSchema = z.object({
  a: phrase,
  b: phrase,
  expected: z.enum(RELATIONS),
  consent: z.boolean().default(false),
});

export type Pair = z.infer<typeof pairSchema>;

export const signupSchema = z.object({
  email: z.string().trim().max(254).email("enter a valid email address"),
  terms: z.literal(true, { message: "accept the terms of use" }),
});
