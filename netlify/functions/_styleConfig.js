import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

export function getStyleName() {
  const value = (process.env.STYLE || "gta6").trim();
  return value || "gta6";
}

function resolveConfigPath(style) {
  const candidates = [
    join(process.cwd(), "public", "styles", style, "config.json"),
    join(MODULE_DIR, "..", "..", "public", "styles", style, "config.json"),
    join(MODULE_DIR, "public", "styles", style, "config.json"),
  ];
  return candidates.find((path) => existsSync(path)) || candidates[0];
}

/**
 * Load public/styles/[style]/config.json and expand {references}
 * in the prompt to absolute image URLs.
 */
export function loadStyleConfig({ origin, style = getStyleName() }) {
  const safeStyle = style.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeStyle) {
    throw new Error("STYLE non valido");
  }

  const configPath = resolveConfigPath(safeStyle);
  let raw;
  try {
    raw = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (err) {
    const error = new Error(`Config stile non trovato: ${safeStyle}`);
    error.cause = err;
    error.code = "STYLE_CONFIG_NOT_FOUND";
    throw error;
  }

  const baseOrigin = String(origin || "").replace(/\/$/, "");
  const assetBase = `${baseOrigin}/styles/${safeStyle}`;
  const references = Array.isArray(raw.references) ? raw.references : [];
  const absoluteReferences = references.map((file) => {
    const name = String(file || "").replace(/^\/+/, "");
    return `${assetBase}/${name}`;
  });

  const refsText = absoluteReferences.join("\n");
  const prompt = String(raw.prompt || "")
    .replaceAll("{references}", refsText)
    .replaceAll("{referenes}", refsText);

  return {
    ...raw,
    style: raw.style || safeStyle,
    prompt,
    references: absoluteReferences,
    logoUrl: `${assetBase}/logo.png`,
    styleSheetUrl: `${assetBase}/style.css`,
  };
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
