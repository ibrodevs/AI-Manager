/** Keep the transcript intact; only simplify the text sent to browser TTS. */
export function textForSpeech(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/gi, "$1")
    .replace(/https?:\/\/[^\s)]+/gi, "ссылка")
    .replace(/\\(?:r\\n|n|r|t)/gi, ". ")
    .replace(/[\\/]+/g, ". ")
    .replace(/\bAI[-\s]+(ассистент|администратор|менеджер)/gi, "виртуальный $1")
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function pickRussianVoice<T extends { name: string; lang: string }>(voices: readonly T[]): T | null {
  const russian = voices.filter((voice) => /^ru(?:[-_]|$)/i.test(voice.lang));
  return russian.find((voice) => /milena/i.test(voice.name) && /enhanced|premium/i.test(voice.name))
    ?? russian.find((voice) => /milena/i.test(voice.name))
    ?? russian.find((voice) => /^ru[-_]ru$/i.test(voice.lang))
    ?? russian[0]
    ?? null;
}

/** Safari can expose voices after the first getVoices() call. */
export function waitForRussianVoice(synth: SpeechSynthesis, timeoutMs = 1500): Promise<SpeechSynthesisVoice | null> {
  const available = pickRussianVoice(synth.getVoices());
  if (available || typeof synth.addEventListener !== "function") return Promise.resolve(available);

  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    let settled = false;
    const finish = (voice: SpeechSynthesisVoice | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      synth.removeEventListener("voiceschanged", changed);
      resolve(voice);
    };
    const changed = () => {
      const voice = pickRussianVoice(synth.getVoices());
      if (voice) finish(voice);
    };
    timer = setTimeout(() => finish(pickRussianVoice(synth.getVoices())), timeoutMs);
    synth.addEventListener("voiceschanged", changed);
    changed();
  });
}
