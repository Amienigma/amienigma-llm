import { createFileRoute } from "@tanstack/react-router";
import { ratioHint } from "@/lib/chat/image-intent";

// Free + unadulterated image chain, by cyroten's direction.
// 1. Pollinations (Sana) — free, no key, seconds, small watermark,
//    rate-limited per IP.
// 2. AI Horde — free anonymous key, truly uncensored NSFW-native
//    models (nsfw:true, censor_nsfw:false), volunteer GPUs so it
//    queues: POST returns a jobId, GET ?job= polls it.
// 3. xAI grok-imagine — only if XAI_API_KEY is configured.
const HORDE_MODELS = [
  "WAI-NSFW-illustrious-SDXL",
  "CyberRealistic Pony",
  "Deliberate",
  "AlbedoBase XL (SDXL)",
  "Juggernaut XL",
  "Flux.1-Schnell fp8 (Compact)",
  "Z-Image-Turbo",
  "AMPonyXL",
  "NTR MIX IL-Noob XL",
];
const HORDE_HEADERS = {
  "Content-Type": "application/json",
  apikey: "0000000000",
  "Client-Agent": "amienigma:1.0:cyroten",
};

const DIMS: Record<string, [number, number]> = {
  "1:1": [768, 768],
  "16:9": [1024, 576],
  "9:16": [576, 1024],
  "4:3": [1024, 768],
  "3:4": [768, 1024],
};

async function pollinations(prompt: string, ratio: string): Promise<string | null> {
  const [w, h] = DIMS[ratio] ?? DIMS["1:1"];
  const seed = Math.floor(Math.random() * 1_000_000);
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=${w}&height=${h}&nologo=true&seed=${seed}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) return null;
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

async function hordeSubmit(
  prompt: string,
  ratio: string,
): Promise<{ jobId: string } | null> {
  const [w, h] = DIMS[ratio] ?? DIMS["1:1"];
  const scale = Math.min(1, 576 / Math.max(w, h));
  const width = Math.max(256, Math.round((w * scale) / 64) * 64);
  const height = Math.max(256, Math.round((h * scale) / 64) * 64);
  try {
    const res = await fetch("https://aihorde.net/api/v2/generate/async", {
      method: "POST",
      headers: HORDE_HEADERS,
      body: JSON.stringify({
        prompt,
        params: { width, height, steps: 28, n: 1 },
        nsfw: true,
        censor_nsfw: false,
        models: HORDE_MODELS,
        r2: true,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { id?: string };
    return json.id ? { jobId: json.id } : null;
  } catch {
    return null;
  }
}

async function ovhImage(prompt: string, ratio: string): Promise<string | null> {
  const size = ratio === "16:9" ? "1792x1024" : ratio === "9:16" ? "1024x1792" : "1024x1024";
  try {
    const res = await fetch("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "stable-diffusion-xl-base-v10", prompt, n: 1, size }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { url?: string; b64_json?: string }[] };
    const d = json.data?.[0];
    if (d?.url) return d.url;
    if (d?.b64_json) return `data:image/png;base64,${d.b64_json}`;
    return null;
  } catch { return null; }
}

async function xai(prompt: string, ratio: string): Promise<string | null> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch("https://api.x.ai/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "grok-imagine-image",
        prompt: `${prompt}. ${ratioHint(ratio)} No watermarks, no text overlays.`,
        n: 1,
        resolution: "1k",
        response_format: "url",
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { url?: string }[] };
    return json.data?.[0]?.url ?? null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/imagine")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const job = new URL(request.url).searchParams.get("job");
        if (!job || !/^[a-f0-9-]{36}$/.test(job)) {
          return Response.json({ error: "Missing job id." }, { status: 400 });
        }
        const check = await fetch(`https://aihorde.net/api/v2/generate/check/${job}`, {
          headers: HORDE_HEADERS,
          signal: AbortSignal.timeout(20_000),
        }).catch(() => null);
        if (!check?.ok) {
          return Response.json({ done: false, error: "Queue check failed." });
        }
        const state = (await check.json()) as {
          done: boolean;
          faulted: boolean;
          wait_time: number;
          queue_position: number;
        };
        if (state.faulted) {
          return Response.json({ done: true, error: "The Horde job faulted. Try again." });
        }
        if (!state.done) {
          return Response.json({
            done: false,
            queuePosition: state.queue_position,
            waitSeconds: state.wait_time,
          });
        }
        const status = await fetch(`https://aihorde.net/api/v2/generate/status/${job}`, {
          headers: HORDE_HEADERS,
          signal: AbortSignal.timeout(20_000),
        }).catch(() => null);
        const json = (await status?.json().catch(() => null)) as {
          generations?: { img?: string; censored?: boolean; model?: string }[];
        } | null;
        const gen = json?.generations?.[0];
        if (!gen?.img) {
          return Response.json({ done: true, error: "No image came back from the Horde." });
        }
        return Response.json({
          done: true,
          url: gen.img,
          provider: "ai-horde",
          model: gen.model,
          censored: Boolean(gen.censored),
        });
      },
      POST: async ({ request }) => {
        let body: { prompt?: string; ratio?: string; engine?: string };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Invalid request." }, { status: 400 });
        }
        const prompt = (body.prompt ?? "").trim().slice(0, 1500);
        if (prompt.length < 3) {
          return Response.json({ error: "Describe the image you want." }, { status: 400 });
        }
        const ratio = body.ratio ?? "1:1";
        const engine = body.engine ?? "auto";

        if (engine === "horde") {
          const job = await hordeSubmit(prompt, ratio);
          if (job) return Response.json({ ...job, provider: "ai-horde" }, { status: 202 });
          return Response.json({ error: "AI Horde did not accept the job." }, { status: 502 });
        }
        if (engine === "ovh") {
          const img = await ovhImage(prompt, ratio);
          if (img) return Response.json({ url: img, provider: "ovh", model: "stable-diffusion-xl" });
          return Response.json({ error: "OVH anonymous tier is rate-limited right now." }, { status: 502 });
        }
        if (engine !== "xai") {
          const img = await pollinations(prompt, ratio);
          if (img) return Response.json({ url: img, provider: "pollinations", model: "sana" });
          const ovh = await ovhImage(prompt, ratio);
          if (ovh) return Response.json({ url: ovh, provider: "ovh", model: "stable-diffusion-xl" });
          if (engine === "pollinations") {
            return Response.json(
              { error: "Pollinations is rate-limited right now. Try the Horde engine." },
              { status: 502 },
            );
          }
          const job = await hordeSubmit(prompt, ratio);
          if (job) return Response.json({ ...job, provider: "ai-horde" }, { status: 202 });
        }
        const url = await xai(prompt, ratio);
        if (url) return Response.json({ url, provider: "xai", model: "grok-imagine-image" });
        return Response.json(
          { error: "No free image server answered. Wait a minute and try again." },
          { status: 502 },
        );
      },
    },
  },
});
