import { createFileRoute } from "@tanstack/react-router";
import { FREE_MODELS } from "@/lib/chat/free-models";
import { listProviders } from "@/lib/llm/providers.server";

// Pinkroot server hookup: live health of every model server
// Pinkroot can route to — the free/uncensored chain (no key
// needed) plus keyed providers configured in env. Pings each
// unique upstream origin's /models endpoint with a timeout
// and reports real status + latency. No secrets returned.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const origins = new Map<string, { name: string; modelsUrl: string }>();
        for (const m of FREE_MODELS) {
          const u = new URL(m.url);
          const modelsUrl = m.url.replace(/\/chat\/completions$/, "/models");
          if (!origins.has(u.origin)) {
            origins.set(u.origin, { name: u.hostname, modelsUrl });
          }
        }
        const servers = await Promise.all(
          [...origins.values()].map(async (s) => {
            const started = Date.now();
            try {
              const res = await fetch(s.modelsUrl, {
                method: "GET",
                signal: AbortSignal.timeout(5000),
              });
              return {
                name: s.name,
                url: s.modelsUrl,
                ok: res.status < 500,
                status: res.status,
                latencyMs: Date.now() - started,
              };
            } catch (err) {
              return {
                name: s.name,
                url: s.modelsUrl,
                ok: false,
                status: 0,
                latencyMs: Date.now() - started,
                error: err instanceof Error ? err.message : "unreachable",
              };
            }
          }),
        );
        const keyed = listProviders();
        return Response.json(
          {
            ok: servers.some((s) => s.ok),
            serverTime: new Date().toISOString(),
            runtime: "vercel",
            freeServers: servers,
            freeModels: FREE_MODELS.map((m) => ({
              id: m.id,
              name: m.name,
              model: m.model,
              uncensored: Boolean(m.uncensored),
            })),
            keyedProviders: keyed.map((p) => ({ id: p.id, configured: p.configured })),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
