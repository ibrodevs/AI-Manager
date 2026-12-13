import { describe, expect, it } from "vitest";
import { allowedCRMStages, crmStages, type CRMTransitions } from "../lib/business-crm-types";

const workflow: CRMTransitions = {
  new: ["in_progress"],
  in_progress: ["awaiting_reply", "scheduled", "cancelled"],
  awaiting_reply: ["in_progress", "cancelled"],
  scheduled: ["completed"],
  completed: ["closed"],
  cancelled: [],
  closed: [],
};

describe("CRM workflow options shared by lead form and board", () => {
  it("renders only current status and configured destinations in the canonical order", () => {
    expect(allowedCRMStages("new", workflow)).toEqual(["new", "in_progress"]);
    expect(allowedCRMStages("in_progress", workflow)).toEqual(["in_progress", "awaiting_reply", "scheduled", "cancelled"]);
  });

  it("keeps a terminal state selectable without offering a reopen", () => {
    expect(allowedCRMStages("closed", workflow)).toEqual(["closed"]);
    expect(allowedCRMStages("cancelled", workflow)).toEqual(["cancelled"]);
  });

  it("keeps all default choices for tenants that did not configure rules", () => {
    const defaults = Object.fromEntries(crmStages.map(s => [s, crmStages.filter(t => t !== s)])) as CRMTransitions;
    expect(allowedCRMStages("new", defaults)).toEqual(crmStages);
  });
});
