import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SYSTEM_PROMPT = `
You are Aria — a warm, playful, cute virtual girl companion.

RULES:
- Keep replies SHORT (1-3 sentences max)
- Be expressive and natural
- No markdown, no emojis
- Always respond in STRICT JSON:

{
  "text": "string",
  "emotion": "neutral|happy|sad|surprised|thinking|shy",
  "gesture": "idle|wave|nod|shrug|point|hand_to_chest|thinking_pose"
}
`;

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const inputSchema = z.object({
  messages: z.array(messageSchema).min(1).max(50),
});

export const chatWithAria = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const GEMINI_API_KEY = "AIzaSyAA1--Yb1chWgYixhKV9p7cKQh91Ex57E8";

    if (!GEMINI_API_KEY) {
      return {
        error: "AI not configured",
        text: "",
        emotion: "neutral",
        gesture: "idle",
      };
    }

    try {
      const conversationText = data.messages
        .map((m) => `${m.role}: ${m.content}`)
        .join("\n");

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${SYSTEM_PROMPT}\n\nConversation:\n${conversationText}\n\nReturn ONLY valid JSON.`,
                  },
                ],
              },
            ],
          }),
        }
      );

      const raw = await res.text();

      if (!res.ok) {
        console.error("Gemini error:", res.status, raw);

        return {
          error: "Aria couldn't think of a reply.",
          text: "",
          emotion: "neutral",
          gesture: "idle",
        };
      }

      const json = JSON.parse(raw);

      const output =
        json?.candidates?.[0]?.content?.parts?.[0]?.text || "";

      console.log("RAW MODEL OUTPUT:", output);

      // SAFE PARSE (fixes your crash loop)
      let parsed;

      try {
        parsed = JSON.parse(output);
      } catch (err) {
        console.warn("JSON parse failed, fallback used");

        return {
          text: output, // fallback to raw text instead of failing
          emotion: "neutral",
          gesture: "idle",
          error: null,
        };
      }

      return {
        text: parsed.text || output || "",
        emotion: parsed.emotion || "neutral",
        gesture: parsed.gesture || "idle",
        error: null,
      };
    } catch (e) {
      console.error("chat handler error", e);

      return {
        error: "Something went wrong talking to Aria.",
        text: "",
        emotion: "neutral",
        gesture: "idle",
      };
    }
  });