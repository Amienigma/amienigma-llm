import { freeChain, type FreeModel } from "./free-models.ts";

type Msg = { role: string; content: string };

// Stream plain text from the first free model that answers,
// falling through the chain on HTTP errors / empty replies.
// Mirrors the AmiShadow Android + web AI chain.
export async function completeWithFreeChain(
  request: Request,
  incoming: Msg[],
  system: string,
  choice: string,
): Promise<Response> {
  const chain = freeChain(choice);
  if (chain.length === 0) {
    return Response.json({ error: "Unknown model." }, { status: 400 });
  }
  let lastError = "No free model answered.";
  for (const provider of chain) {
    try {
      const text = await tryProvider(request, provider, incoming, system);
      if (text.trim()) {
        return new Response(`${text.trim()}\n\n— ${provider.name}`, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache",
            "X-Amienigma-Model": provider.id,
          },
        });
      }
      lastError = `${provider.name} returned an empty reply.`;
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") throw err;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  return Response.json(
    {
      error:
        `No free model answered (${lastError}). ` +
        "Anonymous tiers rate-limit per IP — wait a bit or switch model.",
    },
    { status: 502 },
  );
}

async function tryProvider(
  request: Request,
  provider: FreeModel,
  incoming: Msg[],
  system: string,
): Promise<string> {
  const res = await fetch(provider.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
      ...(provider.auth ? { Authorization: `Bearer ${provider.auth}` } : {}),
    },
    body: JSON.stringify({
      model: provider.model,
      stream: true,
      max_tokens: 2048,
      messages: [{ role: "system", content: system }, ...incoming],
    }),
    signal: request.signal,
  });
  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`${provider.name} HTTP ${res.status}`);
  }
  let content = "";
  let reasoning = "";
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const data = trimmed.slice(5).trim();
    if (data === "[DONE]") continue;
    try {
      const json = JSON.parse(data) as {
        choices?: {
          delta?: { content?: string; reasoning_content?: string; reasoning?: string };
          message?: { content?: string };
        }[];
      };
      const delta = json.choices?.[0]?.delta ?? json.choices?.[0]?.message;
      if (delta?.content) content += delta.content;
      const d = delta as { reasoning_content?: string; reasoning?: string } | undefined;
      if (d?.reasoning_content) reasoning += d.reasoning_content;
      if (d?.reasoning) reasoning += d.reasoning;
    } catch {
      /* ignore partial JSON */
    }
  }
  if (!content.trim()) {
    try {
      const whole = JSON.parse(raw) as {
        choices?: { message?: { content?: string } }[];
        error?: unknown;
      };
      content = whole.choices?.[0]?.message?.content ?? "";
      if (!content && whole.error) throw new Error(`${provider.name} error`);
    } catch (err) {
      if (err instanceof Error && err.message.endsWith("error")) throw err;
    }
  }
  return content.trim() ? content : reasoning;
}

// Non-streaming text completion over the free chain, for
// server features (translator, Pinkroot console) that need
// the raw reply instead of a streamed Response.
export async function completeTextWithFreeChain(
  system: string,
  user: string,
  choice: string,
  maxTokens = 1200,
): Promise<{ text: string; provider: string; model: string } | null> {
  const chain = freeChain(choice);
  for (const provider of chain) {
    try {
      const res = await fetch(provider.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          ...(provider.auth ? { Authorization: `Bearer ${provider.auth}` } : {}),
        },
        body: JSON.stringify({
          model: provider.model,
          stream: true,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      const raw = await res.text();
      if (!res.ok) continue;
      let content = "";
      for (const line of raw.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") continue;
        try {
          const json = JSON.parse(data) as {
            choices?: { delta?: { content?: string }; message?: { content?: string } }[];
          };
          const d = json.choices?.[0]?.delta ?? json.choices?.[0]?.message;
          if (d?.content) content += d.content;
        } catch {
          /* ignore partial JSON */
        }
      }
      if (!content.trim()) {
        try {
          const whole = JSON.parse(raw) as {
            choices?: { message?: { content?: string } }[];
          };
          content = whole.choices?.[0]?.message?.content ?? "";
        } catch {
          /* not JSON */
        }
      }
      if (content.trim()) {
        return { text: content.trim(), provider: provider.id, model: provider.model };
      }
    } catch {
      /* try next provider */
    }
  }
  return null;
}
