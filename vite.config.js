import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { pollStatus, startGeneration } from "./netlify/functions/_xai.js";
import {
  consumeGeneration,
  MAX_GENERATIONS_PER_DAY,
} from "./netlify/functions/_generations.js";
import { loadStyleConfig, requestOrigin } from "./netlify/functions/_styleConfig.js";

function localApiPlugin() {
  return {
    name: "elfyourself-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || "/", "http://localhost");

        if (url.pathname === "/config" && req.method === "GET") {
          try {
            const origin = requestOrigin({
              headers: {
                host: req.headers.host,
                "x-forwarded-proto": req.headers["x-forwarded-proto"],
                "x-forwarded-host": req.headers["x-forwarded-host"],
              },
            });
            const config = loadStyleConfig({ origin });
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify(config));
          } catch (err) {
            res.statusCode = err?.code === "STYLE_CONFIG_NOT_FOUND" ? 404 : 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Errore nel caricamento della config" }));
          }
          return;
        }

        if (url.pathname === "/api/generate-video" && req.method === "POST") {
          try {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const raw = Buffer.concat(chunks).toString("utf8");
            const payload = JSON.parse(raw || "{}");
            const apiKey = process.env.XAI_API_KEY;

            if (!apiKey) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(
                JSON.stringify({
                  error:
                    "XAI_API_KEY mancante. Crea un file .env con XAI_API_KEY=... (vedi .env.example).",
                })
              );
              return;
            }

            const generation = consumeGeneration(req.headers.cookie || "");
            if (!generation.allowed) {
              res.statusCode = 429;
              res.setHeader("Content-Type", "application/json");
              if (generation.setCookie) res.setHeader("Set-Cookie", generation.setCookie);
              res.end(
                JSON.stringify({
                  error: generation.error,
                  generations: {
                    used: generation.state.count,
                    remaining: generation.state.remaining,
                    limit: MAX_GENERATIONS_PER_DAY,
                    debug: false,
                  },
                })
              );
              return;
            }

            const result = await startGeneration(apiKey, payload);
            res.statusCode = result.status;
            res.setHeader("Content-Type", "application/json");
            if (result.status >= 200 && result.status < 300) {
              if (generation.setCookie) res.setHeader("Set-Cookie", generation.setCookie);
              res.end(
                JSON.stringify({
                  ...result.body,
                  generations: {
                    used: generation.state.count,
                    remaining: generation.debug
                      ? MAX_GENERATIONS_PER_DAY
                      : generation.state.remaining,
                    limit: MAX_GENERATIONS_PER_DAY,
                    debug: Boolean(generation.debug),
                  },
                })
              );
              return;
            }
            res.end(JSON.stringify(result.body));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Errore locale" }));
          }
          return;
        }

        if (url.pathname === "/api/video-status" && req.method === "GET") {
          try {
            const apiKey = process.env.XAI_API_KEY;
            if (!apiKey) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(
                JSON.stringify({
                  error:
                    "XAI_API_KEY mancante. Crea un file .env con XAI_API_KEY=... (vedi .env.example).",
                })
              );
              return;
            }

            const result = await pollStatus(apiKey, url.searchParams.get("id"));
            res.statusCode = result.status;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(result.body));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Errore locale" }));
          }
          return;
        }

        if (url.pathname === "/api/download-video" && req.method === "GET") {
          try {
            const videoUrl = url.searchParams.get("url");
            const filename = (url.searchParams.get("filename") || `elf-yourself-${Date.now()}.mp4`)
              .replace(/[^\w.\-]+/g, "_");

            if (!videoUrl) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Parametro url obbligatorio" }));
              return;
            }

            let parsed;
            try {
              parsed = new URL(videoUrl);
            } catch {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "URL video non valido" }));
              return;
            }

            const host = parsed.hostname.toLowerCase();
            const allowed =
              parsed.protocol === "https:" &&
              (host === "x.ai" ||
                host.endsWith(".x.ai") ||
                host === "grok.com" ||
                host.endsWith(".grok.com"));

            if (!allowed) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "URL video non consentito" }));
              return;
            }

            const upstream = await fetch(videoUrl);
            if (!upstream.ok) {
              res.statusCode = 502;
              res.setHeader("Content-Type", "application/json");
              res.end(
                JSON.stringify({ error: `Download upstream fallito (${upstream.status})` })
              );
              return;
            }

            const buffer = Buffer.from(await upstream.arrayBuffer());
            res.statusCode = 200;
            res.setHeader("Content-Type", upstream.headers.get("content-type") || "video/mp4");
            res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
            res.setHeader("Cache-Control", "no-store");
            res.end(buffer);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Errore nel download" }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  if (env.XAI_API_KEY) {
    process.env.XAI_API_KEY = env.XAI_API_KEY;
  }
  if (env.STYLE) {
    process.env.STYLE = env.STYLE;
  }

  return {
    plugins: [vue(), tailwindcss(), localApiPlugin()],
  };
});
