import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function getStyleName() {
  const value = (process.env.STYLE || "gta6").trim();
  return value || "gta6";
}

function resolveConfigPath(style) {
  const candidates = [
    join(process.cwd(), "public", "styles", style, "config.json"),
    join(process.cwd(), "styles", style, "config.json"),
    join(process.cwd(), "netlify", "functions", "public", "styles", style, "config.json"),
  ];
  return candidates.find((path) => existsSync(path)) || null;
}

function expandPrompt(text, refsText) {
  return String(text || "")
    .replaceAll("{references}", refsText)
    .replaceAll("{referenes}", refsText);
}

function expandConfig(raw, { origin, style }) {
  const baseOrigin = String(origin || "").replace(/\/$/, "");
  const assetBase = `${baseOrigin}/styles/${style}`;
  const references = Array.isArray(raw.references) ? raw.references : [];
  const absoluteReferences = references.map((file) => {
    const name = String(file || "").replace(/^\/+/, "");
    return `${assetBase}/${name}`;
  });

  const refsText = absoluteReferences.join("\n");
  const promptVideo = expandPrompt(raw.prompt_video || raw.prompt || "", refsText);
  const promptImage = expandPrompt(raw.prompt_image || raw.prompt || "", refsText);

  return {
    ...raw,
    style: raw.style || style,
    prompt_video: promptVideo,
    prompt_image: promptImage,
    // backward-compatible alias
    prompt: promptVideo,
    references: absoluteReferences,
    logoUrl: `${assetBase}/logo.png`,
    styleSheetUrl: `${assetBase}/style.css`,
  };
}

async function readRawConfig(style, origin) {
  const configPath = resolveConfigPath(style);
  if (configPath) {
    return JSON.parse(readFileSync(configPath, "utf8"));
  }

  const url = `${String(origin || "").replace(/\/$/, "")}/styles/${style}/config.json`;
  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error(`Config stile non trovato: ${style}`);
    error.code = "STYLE_CONFIG_NOT_FOUND";
    throw error;
  }
  return response.json();
}

/**
 * Load public/styles/[style]/config.json and expand {references}
 * in prompt_image / prompt_video to absolute image URLs.
 * Leaves {reference} for the client to fill with a random pick.
 */
export async function loadStyleConfig({ origin, style = getStyleName() }) {
  const safeStyle = style.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeStyle) {
    throw new Error("Invalid STYLE");
  }

  try {
    const raw = await readRawConfig(safeStyle, origin);
    return expandConfig(raw, { origin, style: safeStyle });
  } catch (err) {
    if (err?.code === "STYLE_CONFIG_NOT_FOUND") throw err;
    const error = new Error(`Config stile non trovato: ${safeStyle}`);
    error.cause = err;
    error.code = "STYLE_CONFIG_NOT_FOUND";
    throw error;
  }
}

export function requestOrigin(reqLike) {
  const headers = reqLike?.headers || {};
  const proto =
    headers["x-forwarded-proto"] ||
    headers["X-Forwarded-Proto"] ||
    (headers.host?.includes("localhost") ? "http" : "https");
  const host = headers["x-forwarded-host"] || headers["X-Forwarded-Host"] || headers.host;
  if (!host) return "http://localhost:5173";
  return `${proto}://${host}`;
}
