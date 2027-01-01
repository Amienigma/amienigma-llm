export const SAMPLE_PLUGINS = [
  { id: "plug_1", name: "Free Server Health Monitor", version: "live", category: "Metrics", enabled: true, perms: ["/api/health"], desc: "Pings every free model server Pinkroot routes to, every 30 seconds, real latency." },
  { id: "plug_2", name: "Uncensored Chain Router", version: "live", category: "Routing", enabled: true, perms: ["/api/console"], desc: "Console and terminal chat route to DarkRose on the free uncensored chain first." },
  { id: "plug_3", name: "Audit Log Persistence", version: "live", category: "Storage", enabled: true, perms: ["localStorage"], desc: "Real console requests are logged and kept across visits on this device." },
  { id: "plug_4", name: "Keyed Provider Vault", version: "live", category: "Security", enabled: true, perms: ["Server env only"], desc: "OpenRouter/xAI/OpenAI/Anthropic/Gemini keys stay in server env, never shown." },
];

export const SAMPLE_AUDIT_LOGS = [
  {
    id: "log_101",
    timestamp: "Sample · 14:22:01",
    user: "studio",
    event: "KEY_STATUS",
    details: "Provider configuration read for the request console (values not exposed).",
    ip: "local",
    severity: "info",
  },
  {
    id: "log_102",
    timestamp: "Sample · 14:20:15",
    user: "system",
    event: "FALLBACK_TRIGGERED",
    details: "Example fallback narrative: primary timeout, then next configured provider.",
    ip: "local",
    severity: "warning",
  },
  {
    id: "log_103",
    timestamp: "Sample · 13:58:11",
    user: "studio",
    event: "CONSOLE_HINT",
    details: "Live console requests go through /api/console on this app's server.",
    ip: "local",
    severity: "info",
  },
];

export const SAMPLE_ORCH_RULES = [
  { id: 1, name: "DarkRose uncensored first", trigger: "Console or terminal chat with no provider chosen", action: "free:horde-heretic (Qwen3.5 35B Heretic), then the rest of the free chain", status: "Active" },
  { id: 2, name: "Free server fallback", trigger: "A free server errors or returns empty", action: "Fall through flm, free-ai, Pollinations, BlockRun, remaining Horde models", status: "Active" },
  { id: 3, name: "Keyed providers on request", trigger: "A keyed provider is picked in the console", action: "Server env key only, never sent to the browser", status: "Active" },
  { id: 4, name: "Health telemetry", trigger: "Every 30 seconds while Pinkroot is open", action: "Ping each free server /models endpoint, show real status + latency", status: "Active" },
];

export const ENV_HINTS: Record<string, string> = {
  openrouter: "OPENROUTER_API_KEY",
  xai: "XAI_API_KEY",
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
};
