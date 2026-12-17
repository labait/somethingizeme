import { loadStyleConfig, requestOrigin } from "./_styleConfig.js";

function netlifyJson(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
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
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "GET") {
    return netlifyJson(405, { error: "Method not allowed" });
  }

  try {
    const origin = requestOrigin({
      headers: {
        host: event.headers.host || event.headers.Host,
        "x-forwarded-proto": event.headers["x-forwarded-proto"] || event.headers["X-Forwarded-Proto"],
        "x-forwarded-host": event.headers["x-forwarded-host"] || event.headers["X-Forwarded-Host"],
      },
    });
    const config = loadStyleConfig({ origin });
    return netlifyJson(200, config);
  } catch (err) {
    const status = err?.code === "STYLE_CONFIG_NOT_FOUND" ? 404 : 500;
    return netlifyJson(status, { error: err.message || "Errore nel caricamento della config" });
  }
}
