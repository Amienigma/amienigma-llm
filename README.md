# Amienigma AI

**Ask anything. Paint stills. Film short clips.**

**Live:** [amienigma-llm.vercel.app](https://amienigma-llm.vercel.app)  
*(Chat needs a server `OPENROUTER_API_KEY` or `XAI_API_KEY`; stills and video still need `XAI_API_KEY`. The UI works without keys.)*

Amienigma AI is the creative intelligence of [The Original Enigma Studios](https://amienigma.art.blog/) — a personal studio for chat, stills, and short film. Rooted in Neglect Archive, Dark Romanticism, and cybercore night.

> Information is the mission.  
> Curiosity is the vehicle.  
> Exploration never ends.

Where the mission is every mission that is about information.

---

## What you can do

| Mode | What happens |
|------|----------------|
| **Chat** | Ask for plans, writing, explanations, or ideas. Replies arrive from the configured AI provider. Previous chats stay on this device. |
| **Image** | Describe a scene, choose a frame (1:1, 16:9, 9:16, 4:3, or 3:4), and generate a still. |
| **Video** | Describe a shot, choose 16:9, 9:16, or 1:1, and film a 6- or 10-second clip. |
| **Animate stills** | After an image is made, tap Animate to keep the first frame and add camera move and motion. |
| **Discover** | Browse prompt ideas and remix them as an image or a video. |
| **Talk** | Speak into the composer instead of typing. Read a reply aloud from the message actions. |
| **Translate** | Reword a hard message with the Attachment Translator, from pasted text or a `.txt` / `.md` / `.json` / `.csv` file. |
| **Pinkroot** | Inspect which language-model keys the server has configured and send a live request through the console. |

Light and dark themes switch from the header. Images and clips you create are kept in a personal reel in the browser.

In chat you write · what happens:

- A normal question → Amienigma answers  
- “Create an image of…” → a still is generated  
- “Make a video of…” → a clip is filmed  
- “Animate this” → the latest still becomes a video  

---

## Stack

React 19 · TanStack Start · Tailwind CSS · OpenRouter or xAI for chat · optional OpenAI, Anthropic, and Gemini chat adapters · xAI for images and video.

Orbit wordmark. Fraunces + Plus Jakarta Sans. Cream and dark.

---

## Prompts

Reusable system and role prompts live in [`prompts/`](./prompts/):

- `system-amienigma-ai.md` — default Amienigma AI voice
- `neglect-archive-explorer.md` — internet archaeology / rabbit holes
- `108-lock-creative-director.md` — 108 LOCK Law creative director

See [`prompts/README.md`](./prompts/README.md) for the index.

---

## Run it locally

You need **Node.js 22**.

```bash
npm install
export OPENROUTER_API_KEY=your_key
npm run dev
```

The key is read only on the server. It is never sent to the browser. The existing UI
posts conversation history to `/api/chat`, which calls OpenRouter and returns plain
text; no browser API key or separate server is needed.

### Server configuration

Set these in the hosting project's server environment (or export them locally).
`.env.example` documents the names; it is not automatically loaded by the app.
Never use a `VITE_` prefix for an API key or commit a real key.

- `OPENROUTER_API_KEY`: enables OpenRouter chat and takes priority over xAI chat.
- `OPENROUTER_MODEL`: optional model ID; defaults to `openrouter/free`. The free
  router chooses an available free model, so the selected model can vary. Free
  models can have rate limits and availability changes. To use the originally
  requested `meta-llama/llama-3.1-8b-instruct:free` was absent from OpenRouter's
  public catalog when checked on November 7, 2026. Its non-free counterpart is
  paid, so this integration does not silently select it. Set any currently
  available model ID explicitly if you prefer one.
- `OPENROUTER_FALLBACK_MODELS`: optional, comma-separated. When a model returns an
  empty reply (the free router sometimes lands on a reasoning model that spends its
  whole token budget thinking), the request is retried with these models using the
  same key, up to 3 attempts in total within the 60 s deadline. Rate limits and
  provider errors are never retried. Defaults to `google/gemma-4-31b-it:free`; set
  `none` to disable. Recommended for reliability: set `OPENROUTER_MODEL` to one
  fixed model, e.g. `google/gemma-4-31b-it:free` (free) or a low-cost paid model
  such as `anthropic/claude-haiku-5.5`, instead of the random free router.
- `OPENROUTER_SITE_URL`: optional public app URL for OpenRouter's `HTTP-Referer`
  attribution header. Attribution is optional, not an authentication requirement.
  `X-Title` is sent as `amienigma-llm`.
- CORS: `/api/chat` answers cross-origin requests only from the origins listed in
  `src/lib/chat/cors.ts` (currently `https://amienigma.github.io`, for NOCTURNE's
  "Describe a beat"), with `Vary: Origin` on every response and an `OPTIONS`
  preflight handler. Other origins are unaffected.
- `XAI_API_KEY`: continues to power images/video, and chat when no OpenRouter key
  is configured. A failing OpenRouter request does not silently switch providers.
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`: optional extra chat
  providers used by `/api/console`, `/api/translate`, and the shared provider
  layer. Each adapter turns on only when its key is set. Optional model overrides
  are `OPENAI_MODEL`, `ANTHROPIC_MODEL`, `GEMINI_MODEL`, and `XAI_MODEL`.

### Studio sections

- `/` — existing chat, image, video, and Discover studio.
- `/translator` — Attachment Translator from [amitranslation](https://github.com/Amienigma/amitranslation). It rewrites relationship messages with a safety check, then wording suggestions. Paste text or upload a `.txt`, `.md`, `.json`, or `.csv` file (max 80 KB / 12,000 characters). PDF and Word files are not supported, to avoid heavy document parsers. Requests go to `/api/translate`.
- `/pinkroot` — PINKROOT provider console from [pinkroot](https://github.com/Amienigma/pinkroot). The vault and registry show which server keys are configured, never the values. The request console posts to `/api/console` and can only call configured providers (not an arbitrary URL). Dashboard spend and latency show live-only values ($0.00 and — until a console request runs). Plugins and the animated telemetry bars are labeled sample data. The standalone Linux WebSocket bash PTY, host password login, and installer script were not ported — they need a dedicated machine, not this Vercel app.

`GET /api/providers` returns public provider status without secrets.

OpenRouter chat uses non-streaming completions and the existing Amienigma creative
system prompt. The xAI chat path keeps its existing streaming behavior. Requests
accept 1–20 user/assistant messages, each up to 12,000 characters. Provider errors
are sanitized and requests time out after 60 seconds.

For Vercel, add `OPENROUTER_API_KEY` to the appropriate environment, optionally set
`OPENROUTER_MODEL` and `OPENROUTER_SITE_URL`, then deploy the reviewed changes.
This PR does not configure hosting secrets, deploy, or validate a real provider key.
OpenRouter chat does not add image or video support; those still require xAI.
The endpoint remains public, like the existing chat route: apply hosting rate limits
or access controls before exposing a key-backed app to untrusted traffic.

```bash
npm run build
npm run typecheck
```

---

## Signature look — 108 LOCK

**Live grade tool:** [108-lock.vercel.app](https://108-lock.vercel.app) · [repo](https://github.com/Amienigma/108-lock)

Amienigma AI’s cream/dark studio sits beside **108 LOCK**, the night grade and symbol stamp of the house:

> *108 Night is teal weather with a magenta pulse, analog grain, and one true object from the day — nothing added to win the picture.*

Teal `#164e57` · Magenta `#c21e6b` · Courier · 0px radius · Texas symbols.

→ Visual IP: [108 LOCK](https://github.com/Amienigma/108-lock)

---

## Neglect Archive

Art survives where systems decay. This is not a portfolio. This is a corridor.

Dark Romanticism / Contemporary Gothic. Studio: The Original Enigma Studios / Amienigma Studios.

- Blog: [amienigma.art.blog](https://amienigma.art.blog/)  
- GitHub: [Amienigma](https://github.com/Amienigma)  
- Vision notebook (Archive Intelligence): [amienigma_ai](https://github.com/Amienigma/amienigma_ai)

---

*The Original Enigma Studios · Amienigma AI*
