// Free / open-access model chain shared by Amienigma AI,
// AmiShadow Android, and AmiShadow web. No API keys are
// embedded: these are anonymous tiers (AI Horde uses its
// public anonymous key). Verified live 2027-01-01.
// 🔓 = uncensored / heretic / abliterated fine-tunes.

export interface FreeModel {
  id: string;
  name: string;
  url: string;
  model: string;
  auth?: string;
  uncensored?: boolean;
}

const HORDE = "https://oai.aihorde.net/v1/chat/completions";
const HORDE_ANON = "0000000000";

export const FREE_MODELS: FreeModel[] = [
  {
    id: "horde-heretic",
    name: "🔓 Qwen3.5 35B Heretic (Horde) ∞",
    url: HORDE,
    model: "koboldcpp/Qwen3.5-35B-A3B-heretic-v2",
    auth: HORDE_ANON,
    uncensored: true,
  },
  {
    id: "flm-auto",
    name: "flm · auto",
    url: "https://flm.stonech.at/v1/chat/completions",
    model: "auto",
  },
  {
    id: "free-ai",
    name: "🔓 free-ai 35B uncensored",
    url: "https://api.apillmfree.com/v1/chat/completions",
    model: "free-ai",
    uncensored: true,
  },
  {
    id: "pollinations",
    name: "Pollinations · openai-fast",
    url: "https://text.pollinations.ai/openai",
    model: "openai-fast",
  },
  {
    id: "blockrun-lightning",
    name: "BlockRun · Nemotron Lightning",
    url: "https://blockrun.ai/api/v1/chat/completions",
    model: "nvidia/nemotron-3.5-lightning",
  },
  {
    id: "horde-qwen4",
    name: "🔓 Qwen4 35B (Horde) ∞",
    url: HORDE,
    model: "koboldcpp/Qwen4-35B-A3B",
    auth: HORDE_ANON,
    uncensored: true,
  },
  {
    id: "horde-lumimaid",
    name: "🔓 Lumimaid 8B (Horde) ∞",
    url: HORDE,
    model: "koboldcpp/Llama-3-Lumimaid-8B-v0.1",
    auth: HORDE_ANON,
    uncensored: true,
  },
  {
    id: "horde-stheno",
    name: "🔓 Stheno 8B (Horde) ∞",
    url: HORDE,
    model: "koboldcpp/L3-8B-Stheno-v3.2",
    auth: HORDE_ANON,
    uncensored: true,
  },
  {
    id: "horde-meromero",
    name: "🔓 MeroMero 26B uncensored (Horde) ∞",
    url: HORDE,
    model: "koboldcpp/G4-MeroMero-26B-A4B-it-uncensored-heretic",
    auth: HORDE_ANON,
    uncensored: true,
  },
  {
    id: "ovh-qwen38",
    name: "OVH · Qwen3.8 27B (anonymous)",
    url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions",
    model: "Qwen3.8-27B",
  },
  {
    id: "ovh-deepseek",
    name: "OVH · DeepSeek V4.1 Flash (anonymous)",
    url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions",
    model: "DeepSeek-V4.1-Flash-1017",
  },
  {
    id: "ovh-gptoss",
    name: "OVH · GPT-OSS 120B (anonymous)",
    url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions",
    model: "gpt-oss-120b",
  },
  {
    id: "blockrun-ultra",
    name: "BlockRun · Nemotron Ultra 550B",
    url: "https://blockrun.ai/api/v1/chat/completions",
    model: "nvidia/nemotron-3-ultra-550b",
  },
];

// "studio" = existing keyed OpenRouter/xAI route.
// "auto" = whole free chain. "uncensored" = 🔓 subset.
// Otherwise a FREE_MODELS id.
export type ModelChoice = string;

export function freeChain(choice: ModelChoice): FreeModel[] {
  if (choice === "auto") return FREE_MODELS;
  if (choice === "uncensored") return FREE_MODELS.filter((m) => m.uncensored);
  const one = FREE_MODELS.find((m) => m.id === choice);
  return one ? [one] : [];
}
