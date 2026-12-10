/**
 * Create an API key:  npm run create-key -- owner@company.com startup
 * Needs the Redis variables of the deployment (e.g. `vercel env pull .env.local`, then run with them loaded).
 */
import { createKey } from "../lib/keys";
import { isPlan } from "../lib/plans";
import { getStore } from "../lib/store";

const [owner, plan = "free"] = process.argv.slice(2);
if (!owner || !isPlan(plan)) {
  console.error("usage: npm run create-key -- <owner email> <free|startup|business|enterprise>");
  process.exit(1);
}
const store = getStore();
if (store.kind !== "upstash") {
  console.error("Redis variables are not set; a key created in memory would be lost. Load .env.local first.");
  process.exit(1);
}
const key = await createKey(store, owner, plan);
console.log(`API key for ${owner} (${plan} plan). It is shown only once:\n\n  ${key}\n`);
