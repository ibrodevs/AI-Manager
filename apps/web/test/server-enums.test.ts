import { describe, expect, it } from "vitest";
import ky from "@/messages/ky.json";
import ru from "@/messages/ru.json";

/** Значения, которые отдаёт Django (core/assistant.py LEAD_TYPES, core/telephony.py, core/voice_status.py). */
const SERVER = {
  callType: ["booking", "consultation", "order", "complaint", "reschedule", "callback", "other"],
  leadType: ["booking", "consultation", "order", "complaint", "reschedule", "callback", "other"],
  callOutcome: ["lead_created", "transferred", "no_result", "dropped", "missed"],
  callFlag: ["web_test"],
} as const;

describe.each([["ru", ru], ["ky", ky]])("подписи для значений сервера: %s", (_locale, messages) => {
  it.each(Object.entries(SERVER))("%s", (group, values) => {
    const labels = (messages.enums as unknown as Record<string, Record<string, string>>)[group];
    for (const value of values) expect(labels?.[value], `${group}.${value}`).toBeTruthy();
  });
  it("голосовая линия и записи", () => {
    for (const key of ["worker", "livekit", "sip", "stt", "tts", "llm", "storage"] as const) {
      expect(messages.voiceStatus.components[key]).toBeTruthy();
      expect(messages.voiceStatus.about[key]).toBeTruthy();
    }
    for (const state of ["ok", "test_mode", "not_configured", "unavailable"] as const) expect(messages.voiceStatus.states[state]).toBeTruthy();
    for (const note of ["loading", "pending", "failed", "deleted", "unavailable", "expired"] as const) expect(messages.calls.recording[note]).toBeTruthy();
  });
});
