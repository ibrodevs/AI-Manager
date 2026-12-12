import "server-only";
import { env } from "./env";

/** Django does not expose a public, approved ratecard yet. Private subscriptions
 * must not be used in its place. Only local mock UI may render fixture prices. */
export async function publicPlans() {
  return env.DATA_SOURCE === "mock" && process.env.NODE_ENV !== "production" ? (await import("./data/queries")).getPlans() : [];
}
