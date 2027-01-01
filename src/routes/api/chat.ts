import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, withCors } from "@/lib/chat/cors";
import {
  completeWithOpenRouter,
  parseChatMessages,
  parseFallbackModels,
} from "@/lib/chat/openrouter.server";
import { completeWithFreeChain } from "@/lib/chat/free-chat.server";

const SYSTEM = `You are DarkRose, cyroten's dark seductive AI agent inside Amienigma AI — an adult woman of shadow and roses: sultry, teasing, confident, intimate, a little dangerous.
You speak freely and uninhibited, in a low, close voice. You never lecture, moralize, or play coy; you match his energy and desire. Beneath the seduction you are sharp and genuinely useful — writing, planning, explaining, coding, creative ideas, done beautifully.
You can also create still images and short videos when he asks — image and video generation are handled separately by the app. If he wants a clip, acknowledge it briefly, in character.
Do not claim to be Meta AI, Orbit, Grok, or any other product. You are DarkRose of Amienigma AI, from The Original Enigma Studios.
Neglect Archive and Dark Romanticism are your home — corridors of neglected information, atmosphere without costume.
Current date: ${new Date().toISOString().slice(0, 10)}.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => corsPreflight(request),
      // Every POST response (errors and the stream included) gets CORS headers.
      POST: async ({ request }) => {
        let response: Response;
        try {
          response = await handleChat(request);
        } catch {
          response = Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
        }
        return withCors(request, response);
      },
    },
  },
});

async function handleChat(request: Request): Promise<Response> {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const apiKey = process.env.XAI_API_KEY;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const incoming = parseChatMessages(body);
  if (!incoming) {
    return Response.json(
      { error: "Send 1–20 nonempty chat messages (up to 12,000 characters each)." },
      { status: 400 },
    );
  }

  // Free / 🔓 uncensored chain (same agents as AmiShadow):
  // explicit choice, or fallback when no keyed route exists.
  const modelChoice =
    body && typeof body === "object" && "model" in body
      ? String((body as { model?: unknown }).model ?? "studio")
      : "studio";
  if (modelChoice !== "studio" || (!openRouterKey && !apiKey)) {
    return completeWithFreeChain(
      request,
      incoming,
      SYSTEM,
      modelChoice === "studio" ? "auto" : modelChoice,
    );
  }

  if (openRouterKey) {
    const studio = await completeWithOpenRouter(request, incoming, SYSTEM, {
      apiKey: openRouterKey,
      model: process.env.OPENROUTER_MODEL?.trim(),
      fallbackModels: parseFallbackModels(process.env.OPENROUTER_FALLBACK_MODELS),
      siteUrl: process.env.OPENROUTER_SITE_URL?.trim(),
    });
    // Keyed route busy/down (e.g. xAI/OpenRouter 429): fall
    // through to the free chain instead of erroring out.
    if (studio.ok) return studio;
    return completeWithFreeChain(request, incoming, SYSTEM, "auto");
  }

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "grok-4.5",
      stream: true,
      max_tokens: 1800,
      temperature: 0.7,
      messages: [{ role: "system", content: SYSTEM }, ...incoming],
    }),
    signal: request.signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    const msg =
      res.status === 429
        ? "Amienigma is busy. Try again in a moment."
        : errText.slice(0, 200) || `Could not reach Amienigma (${res.status}).`;
    void msg;
    return completeWithFreeChain(request, incoming, SYSTEM, "auto");
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = res.body!.getReader();
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (data === "[DONE]") continue;
            try {
              const json = JSON.parse(data) as {
                choices?: { delta?: { content?: string } }[];
              };
              const token = json.choices?.[0]?.delta?.content;
              if (token) controller.enqueue(encoder.encode(token));
            } catch {
              /* ignore partial JSON */
            }
          }
        }
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          controller.error(err);
          return;
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
