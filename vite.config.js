import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import {
  pollImageStatus,
  pollStatus,
  startGeneration,
  startImageEdit,
} from "./netlify/functions/_xai.js";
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
            const config = await loadStyleConfig({ origin });
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify(config));
          } catch (err) {
            res.statusCode = err?.code === "STYLE_CONFIG_NOT_FOUND" ? 404 : 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Failed to load style config" }));
          }
          return;
        }

        async function handleGenerate(req, res, runner) {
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
                  "XAI_API_KEY missing. Create a .env file with XAI_API_KEY=... (see .env.example).",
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

          const result = await runner(apiKey, payload);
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
        }

        if (url.pathname === "/api/generate-video" && req.method === "POST") {
          try {
            await handleGenerate(req, res, startGeneration);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Local error" }));
          }
          return;
        }

        if (url.pathname === "/api/generate-image" && req.method === "POST") {
          try {
            await handleGenerate(req, res, startImageEdit);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Local error" }));
          }
          return;
        }

        async function handleStatus(req, res, poller) {
          const apiKey = process.env.XAI_API_KEY;
          if (!apiKey) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                error:
                  "XAI_API_KEY missing. Create a .env file with XAI_API_KEY=... (see .env.example).",
              })
            );
            return;
          }

          const result = await poller(apiKey, url.searchParams.get("id"));
          res.statusCode = result.status;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(result.body));
        }

        if (url.pathname === "/api/video-status" && req.method === "GET") {
          try {
            await handleStatus(req, res, pollStatus);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Local error" }));
          }
          return;
        }

        if (url.pathname === "/api/image-status" && req.method === "GET") {
          try {
            await handleStatus(req, res, pollImageStatus);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Local error" }));
          }
          return;
        }

        if (url.pathname === "/api/download-video" && req.method === "GET") {
          try {
            const videoUrl = url.searchParams.get("url");

            if (!videoUrl) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Missing url parameter" }));
              return;
            }

            let parsed;
            try {
              parsed = new URL(videoUrl);
            } catch {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Invalid video URL" }));
              return;
            }

            const host = parsed.hostname.toLowerCase();
            const allowed =
              parsed.protocol === "https:" &&
              !parsed.username &&
              !parsed.password &&
              (host === "x.ai" ||
                host.endsWith(".x.ai") ||
                host === "grok.com" ||
                host.endsWith(".grok.com"));

            if (!allowed) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Video URL not allowed" }));
              return;
            }

            // Redirect instead of buffering (keeps parity with Netlify function limits).
            res.statusCode = 302;
            res.setHeader("Location", videoUrl);
            res.setHeader("Cache-Control", "no-store");
            res.end();
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message || "Download error" }));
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
