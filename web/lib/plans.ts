export type PlanName = "free" | "startup" | "business" | "enterprise";

export interface Plan {
  /** pairs included per calendar month */
  monthlyPairs: number;
  /** requests per minute */
  rpm: number;
  /** may go over the monthly allowance (billed as overage) */
  overage: boolean;
}

export const PLANS: Record<PlanName, Plan> = {
  free: { monthlyPairs: 1_000, rpm: 20, overage: false },
  startup: { monthlyPairs: 100_000, rpm: 60, overage: true },
  business: { monthlyPairs: 2_000_000, rpm: 600, overage: true },
  enterprise: { monthlyPairs: Number.MAX_SAFE_INTEGER, rpm: 3_000, overage: true },
};

export function isPlan(x: string): x is PlanName {
  return x in PLANS;
}
