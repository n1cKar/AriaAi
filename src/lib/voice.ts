// Browser Speech Synthesis + Speech Recognition helpers (no ElevenLabs).

export function getFemaleVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  const voices = window.speechSynthesis.getVoices();
  const femaleHints = /female|woman|girl|samantha|zira|aria|jenny|susan|karen|tessa|fiona|moira|veena|sara|amelie|amy|emma|joanna|kendra|kimberly|salli|ivy|nicole|google uk english female|google us english/i;
  const englishFemale = voices.filter(
    (v) => /^en[-_]/i.test(v.lang) && (femaleHints.test(v.name) || /female/i.test(v.name)),
  );
  if (englishFemale.length > 0) return englishFemale;
  // Fallback: any English voice
  return voices.filter((v) => /^en[-_]/i.test(v.lang));
}

export function speak(
  text: string,
  voice: SpeechSynthesisVoice | null,
  opts: { onStart?: () => void; onEnd?: () => void; onBoundary?: () => void } = {},
) {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.pitch = 1.35; // cute
  u.rate = 1.02;
  u.volume = 1;
  u.onstart = () => opts.onStart?.();
  u.onend = () => opts.onEnd?.();
  u.onboundary = () => opts.onBoundary?.();
  window.speechSynthesis.speak(u);
  return u;
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

// ---- Speech Recognition ----
type SR = any;
export function createRecognizer(onResult: (text: string, isFinal: boolean) => void, onEnd: () => void): SR | null {
  if (typeof window === "undefined") return null;
  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRecognition) return null;
  const r = new SpeechRecognition();
  r.lang = "en-US";
  r.interimResults = true;
  r.continuous = false;
  r.onresult = (ev: any) => {
    let text = "";
    let isFinal = false;
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      text += ev.results[i][0].transcript;
      if (ev.results[i].isFinal) isFinal = true;
    }
    onResult(text, isFinal);
  };
  r.onend = onEnd;
  r.onerror = onEnd;
  return r;
}
