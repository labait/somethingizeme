const ALLOWED_HOST_SUFFIXES = [".x.ai", ".grok.com"];

function isAllowedVideoUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_HOST_SUFFIXES.some(
      (suffix) => host === suffix.slice(1) || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

function safeFilename(name) {
  const base = (name || "elf-yourself.mp4").replace(/[^\w.\-]+/g, "_");
  return base.toLowerCase().endsWith(".mp4") ? base : `${base}.mp4`;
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
    return {
      statusCode: 405,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  const videoUrl = event.queryStringParameters?.url;
  const filename = safeFilename(
    event.queryStringParameters?.filename || `elf-yourself-${Date.now()}.mp4`
  );

  if (!videoUrl) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Parametro url obbligatorio" }),
    };
  }

  if (!isAllowedVideoUrl(videoUrl)) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "URL video non consentito" }),
    };
  }

  try {
    const upstream = await fetch(videoUrl);
    if (!upstream.ok) {
      return {
        statusCode: 502,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: `Download upstream fallito (${upstream.status})` }),
      };
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type") || "video/mp4";

    return {
      statusCode: 200,
      isBase64Encoded: true,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "Content-Length": String(buffer.length),
      },
      body: buffer.toString("base64"),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message || "Errore nel download del video" }),
    };
  }
}
