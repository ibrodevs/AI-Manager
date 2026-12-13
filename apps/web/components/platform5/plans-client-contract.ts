import type { Limits,PlanCode } from "./plan-types";
export type PlanMutation={code:PlanCode; expectedVersion:number; label:string; description:string; priceMinor:number|null; currency:string|null; state:string;reason:string;limits:Limits};
