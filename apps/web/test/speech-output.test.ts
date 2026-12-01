import { describe, expect, it } from "vitest";
import { pickRussianVoice, textForSpeech, waitForRussianVoice } from "../lib/speech-output";

describe("browser speech output", () => {
  it("does not read links, backslashes, or markup aloud", () => {
    const spoken = textForSpeech("AI-ассистент: [адрес](https://example.com/a/b) \\n https://example.com/x/y \\ ");
    expect(spoken).toContain("виртуальный ассистент");
    expect(spoken).toContain("адрес");
    expect(spoken).toContain("ссылка");
    expect(spoken).not.toMatch(/[\\/\[\]`]/);
  });

  it("prefers the installed Russian voice over the English default", () => {
    expect(pickRussianVoice([
      { name: "Alex", lang: "en-US" },
      { name: "Milena", lang: "ru_RU" },
    ])).toEqual({ name: "Milena", lang: "ru_RU" });
  });

  it("waits for Safari's voiceschanged when voices are initially empty", async () => {
    let voices: Array<{ name: string; lang: string }> = [];
    let changed: (() => void) | undefined;
    const synth = {
      getVoices: () => voices,
      addEventListener: (_: string, listener: () => void) => { changed = listener; },
      removeEventListener: () => { changed = undefined; },
    } as unknown as SpeechSynthesis;
    const pending = waitForRussianVoice(synth, 100);
    voices = [{ name: "Milena", lang: "ru-RU" }];
    changed?.();
    expect(await pending).toEqual({ name: "Milena", lang: "ru-RU" });
  });
});
