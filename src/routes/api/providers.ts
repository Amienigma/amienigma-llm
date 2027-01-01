import { createFileRoute } from "@tanstack/react-router";
import { FREE_MODELS } from "@/lib/chat/free-models";
import { firstConfiguredProvider, listProviders } from "@/lib/llm/providers.server";

export const Route = createFileRoute("/api/providers")({
  server: {
    handlers: {
      GET: async () => {
        const keyed = listProviders();
        // Free model servers Pinkroot is hooked to: anonymous
        // tiers, always configured, no key required.
        const free = FREE_MODELS.map((m) => ({
          id: `free:${m.id}`,
          name: m.name,
          configured: true,
          defaultModel: m.model,
          models: [m.model],
          baseUrl: m.url.replace(/\/chat\/completions$/, ""),
          protocol: "REST/JSON (OpenAI-compat, anonymous)",
        }));
        const providers = [...free, ...keyed];
        return Response.json(
          {
            providers,
            defaultProvider: "free:horde-heretic",
            sampleNote:
              "Free servers are anonymous tiers and always ready. Keyed providers are configured only when a server environment variable is set. Key values are never returned.",
          },
          {
            headers: { "Cache-Control": "no-store" },
          },
        );
      },
    },
  },
});
