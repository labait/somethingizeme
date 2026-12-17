const ALLOWED_HOST_SUFFIXES = [".x.ai", ".grok.com"];

function isAllowedVideoUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_HOST_SUFFIXES.some(
      (suffix) => host === suffix.slice(1) || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

/**
 * Do not buffer/proxy MP4 bytes through the function (Netlify sync responses
 * cap around 6MB, and base64 makes that worse). Validate the CDN URL, then
 * redirect so the browser downloads directly from vidgen.x.ai / grok hosts.
 */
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
    return json(405, { error: "Method not allowed" });
  }

  const videoUrl = event.queryStringParameters?.url;
  if (!videoUrl) {
    return json(400, { error: "Missing url parameter" });
  }

  if (!isAllowedVideoUrl(videoUrl)) {
    return json(400, { error: "Video URL not allowed" });
  }

  return {
    statusCode: 302,
    headers: {
      Location: videoUrl,
      "Cache-Control": "no-store",
    },
    body: "",
  };
}
