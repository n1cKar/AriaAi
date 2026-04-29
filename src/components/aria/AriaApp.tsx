import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, Sparkles, Heart } from "lucide-react";
import Avatar3D, { AriaEmotion, AriaGesture } from "@/components/aria/Avatar3D";
import { createRecognizer, getFemaleVoices, speak, stopSpeaking } from "@/lib/voice";
import { chatWithAria } from "@/server/chat.functions";
import { useServerFn } from "@tanstack/react-start";

type Msg = { role: "user" | "assistant"; content: string };
type Status = "idle" | "listening" | "thinking" | "speaking";

const emotionColor: Record<AriaEmotion, string> = {
  neutral: "var(--aria-lavender)",
  happy: "var(--aria-peach)",
  sad: "var(--aria-mint)",
  surprised: "var(--aria-blush)",
  thinking: "var(--aria-lavender)",
  shy: "var(--aria-blush)",
};

export default function AriaApp() {
  const callChat = useServerFn(chatWithAria);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Hi! I'm Aria. Tap the mic and let's chat." },
  ]);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [emotion, setEmotion] = useState<AriaEmotion>("happy");
  const [gesture, setGesture] = useState<AriaGesture>("idle");
  const [subtitle, setSubtitle] = useState("Hi there!");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceIdx, setVoiceIdx] = useState(0);
  const [avatarLoaded, setAvatarLoaded] = useState(false);
  const [avatarErr, setAvatarErr] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const recognizerRef = useRef<any>(null);
  const lipsyncRAF = useRef<number | null>(null);

  // Load voices
  useEffect(() => {
    const load = () => {
      const v = getFemaleVoices();
      setVoices(v);
    };
    load();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = load;
    }
  }, []);

  const selectedVoice = voices[voiceIdx] ?? null;

  // Procedural lip sync: when speaking, oscillate audioLevel naturally
  useEffect(() => {
    if (status !== "speaking") {
      setAudioLevel(0);
      if (lipsyncRAF.current) cancelAnimationFrame(lipsyncRAF.current);
      return;
    }
    let last = performance.now();
    const tick = () => {
      const t = performance.now() / 1000;
      // Combine multiple sines for natural mouth movement
      const v = Math.abs(Math.sin(t * 9) * 0.5 + Math.sin(t * 14) * 0.3 + Math.sin(t * 5) * 0.2);
      setAudioLevel(Math.min(1, v));
      lipsyncRAF.current = requestAnimationFrame(tick);
    };
    lipsyncRAF.current = requestAnimationFrame(tick);
    return () => {
      if (lipsyncRAF.current) cancelAnimationFrame(lipsyncRAF.current);
    };
  }, [status]);

  const sendMessage = async (userText: string) => {
    if (!userText.trim()) return;
    const userMsg: Msg = { role: "user", content: userText.trim() };
    const next = [...messages, userMsg];
    setMessages(next);
    setStatus("thinking");
    setEmotion("thinking");
    setGesture("thinking_pose");

    try {
      const res = await callChat({ data: { messages: next } });
      if (res.error || !res.text) {
        const errText = res.error || "Sorry, I had trouble responding.";
        setSubtitle(errText);
        setMessages((m) => [...m, { role: "assistant", content: errText }]);
        setStatus("idle");
        setEmotion("sad");
        setGesture("shrug");
        return;
      }
      const em = res.emotion as AriaEmotion;
      const ge = res.gesture as AriaGesture;
      setEmotion(em);
      setGesture(ge);
      setSubtitle(res.text);
      setMessages((m) => [...m, { role: "assistant", content: res.text }]);
      setStatus("speaking");
      speak(res.text, selectedVoice, {
        onEnd: () => {
          setStatus("idle");
          setGesture("idle");
        },
      });
    } catch (e) {
      console.error(e);
      setStatus("idle");
      setEmotion("sad");
      setSubtitle("Something went wrong.");
    }
  };

  const toggleMic = () => {
    if (micActive) {
      recognizerRef.current?.stop?.();
      setMicActive(false);
      setStatus("idle");
      return;
    }
    stopSpeaking();
    const r = createRecognizer(
      (txt, isFinal) => {
        setText(txt);
        if (isFinal) {
          setMicActive(false);
          setText("");
          sendMessage(txt);
        }
      },
      () => {
        setMicActive(false);
        if (status === "listening") setStatus("idle");
      },
    );
    if (!r) {
      alert("Speech recognition isn't supported in this browser. Try Chrome or Edge.");
      return;
    }
    recognizerRef.current = r;
    try {
      r.start();
      setMicActive(true);
      setStatus("listening");
    } catch {
      setMicActive(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const t = text;
    setText("");
    sendMessage(t);
  };

  const sparkles = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 12,
        duration: 12 + Math.random() * 14,
        size: 4 + Math.random() * 8,
      })),
    [],
  );

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Floating sparkles */}
      <div className="pointer-events-none absolute inset-0 z-0">
        {sparkles.map((s, i) => (
          <div
            key={i}
            className="sparkle absolute rounded-full bg-white/70"
            style={{
              left: `${s.left}%`,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
              animationDuration: `${s.duration}s`,
              boxShadow: "0 0 8px rgba(255,255,255,0.8)",
            }}
          />
        ))}
      </div>

      {/* Header */}
      <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-aria-blush text-white shadow-md">
            <Heart className="h-4 w-4 fill-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--foreground)" }}>
              Aria
            </h1>
            <p className="text-xs opacity-70">your virtual friend</p>
          </div>
        </div>
        {voices.length > 0 && (
          <div className="glass flex items-center gap-2 rounded-full px-3 py-2 text-xs">
            <Volume2 className="h-3.5 w-3.5" />
            <select
              className="bg-transparent outline-none max-w-[160px] truncate"
              value={voiceIdx}
              onChange={(e) => setVoiceIdx(Number(e.target.value))}
            >
              {voices.map((v, i) => (
                <option key={v.name} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {/* Mood ring glow behind avatar */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70 animate-mood-ring"
        style={{
          background: `radial-gradient(circle, ${emotionColor[emotion]} 0%, transparent 65%)`,
          filter: "blur(60px)",
          transition: "background 1.2s ease",
        }}
      />

      {/* 3D Avatar */}
      <main className="relative z-10 flex h-screen w-full items-center justify-center">
        <div className="h-full w-full max-w-3xl">
          <Avatar3D
            vrmUrl="https://cdn.jsdelivr.net/gh/vrm-c/UniVRM@master/Tests/Models/Alicia_vrm-0.51/AliciaSolid_vrm-0.51.vrm"
            emotion={emotion}
            gesture={gesture}
            speaking={status === "speaking"}
            audioLevel={audioLevel}
            onLoad={() => setAvatarLoaded(true)}
            onError={(m) => setAvatarErr(m)}
          />
        </div>

        {!avatarLoaded && !avatarErr && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="glass rounded-2xl px-6 py-4 text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 animate-pulse-soft" />
              Loading Aria...
            </div>
          </div>
        )}
        {avatarErr && (
          <div className="absolute inset-0 flex items-center justify-center px-6">
            <div className="glass max-w-sm rounded-2xl p-5 text-sm text-center">
              <p className="font-semibold mb-1">Avatar didn't load</p>
              <p className="opacity-80">{avatarErr}</p>
            </div>
          </div>
        )}
      </main>

      {/* Subtitle */}
      {subtitle && (
        <div className="pointer-events-none absolute bottom-44 left-1/2 z-20 w-full max-w-xl -translate-x-1/2 px-6">
          <div className="glass mx-auto rounded-2xl px-5 py-3 text-center text-sm shadow-lg animate-pulse-soft">
            {status === "speaking" ? subtitle : subtitle}
          </div>
        </div>
      )}

      {/* Status pill */}
      <div className="pointer-events-none absolute bottom-36 left-1/2 z-20 -translate-x-1/2">
        <div
          className="glass rounded-full px-4 py-1.5 text-xs font-medium uppercase tracking-wider"
          style={{ color: "var(--aria-blush)" }}
        >
          {status === "idle" && "● ready"}
          {status === "listening" && "● listening…"}
          {status === "thinking" && "● thinking…"}
          {status === "speaking" && "● speaking…"}
        </div>
      </div>

      {/* Chat dock */}
      <form
        onSubmit={handleSubmit}
        className="absolute bottom-6 left-1/2 z-20 flex w-full max-w-xl -translate-x-1/2 items-center gap-3 px-4"
      >
        <button
          type="button"
          onClick={toggleMic}
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-lg transition-all ${
            micActive
              ? "scale-110 animate-pulse-soft text-white"
              : "glass hover:scale-105"
          }`}
          style={micActive ? { background: "var(--aria-blush)" } : undefined}
          aria-label="Microphone"
        >
          {micActive ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </button>
        <div className="glass flex flex-1 items-center gap-2 rounded-full px-4 py-3">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={micActive ? "Listening…" : "Say something to Aria…"}
            className="flex-1 bg-transparent outline-none placeholder:opacity-60 text-sm"
          />
          <button
            type="submit"
            disabled={!text.trim() || status === "thinking"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-md transition disabled:opacity-40"
            style={{ background: "var(--aria-blush)" }}
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
