import { startGeneration } from "./_xai.js";
import { consumeGeneration, MAX_GENERATIONS_PER_DAY } from "./_generations.js";

function netlifyJson(statusCode, body, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return netlifyJson(405, { error: "Method not allowed" });
  }

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    return netlifyJson(500, {
      error: "XAI_API_KEY non configurata. Impostala nelle Environment variables di Netlify.",
    });
  }

  const generation = consumeGeneration(event.headers.cookie || event.headers.Cookie || "");
  if (!generation.allowed) {
    const headers = generation.setCookie ? { "Set-Cookie": generation.setCookie } : {};
    return netlifyJson(
      429,
      {
        error: generation.error,
        generations: {
          used: generation.state.count,
          remaining: generation.state.remaining,
          limit: MAX_GENERATIONS_PER_DAY,
          debug: false,
        },
      },
      headers
    );
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return netlifyJson(400, { error: "JSON non valido" });
  }

  try {
    const result = await startGeneration(apiKey, payload);
    const body =
      result.status >= 200 && result.status < 300
        ? {
            ...result.body,
            generations: {
              used: generation.state.count,
              remaining: generation.debug
                ? MAX_GENERATIONS_PER_DAY
                : generation.state.remaining,
              limit: MAX_GENERATIONS_PER_DAY,
              debug: Boolean(generation.debug),
            },
          }
        : result.body;

    // Count only successful start requests (skip Set-Cookie in debug mode)
    const headers =
      result.status >= 200 && result.status < 300 && generation.setCookie
        ? { "Set-Cookie": generation.setCookie }
        : {};

    return netlifyJson(result.status, body, headers);
  } catch (err) {
    return netlifyJson(502, { error: err.message || "Errore di rete verso x.ai" });
  }
}
