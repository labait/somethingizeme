export const XAI_BASE = "https://api.x.ai";

export const DEFAULT_PROMPT =
  "Transform this person into a cheerful Christmas elf dancing joyfully in a cozy snowy workshop. Green elf hat with a gold bell, striped red-and-green outfit, warm fairy lights, soft snowfall, playful festive motion, cinematic holiday look.";

export function jsonResponse(status, body) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function parseUpstreamJson(text) {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      result: {
        status: 502,
        body: { error: "Invalid response from x.ai", detail: text.slice(0, 300) },
      },
    };
  }
}

function requireImageDataUrl(payload) {
  const imageDataUrl = payload.imageDataUrl || payload.image?.url;
  if (!imageDataUrl || typeof imageDataUrl !== "string") {
    return { error: { status: 400, body: { error: "imageDataUrl is required" } } };
  }
  if (!imageDataUrl.startsWith("data:image/")) {
    return {
      error: { status: 400, body: { error: "Image must be a data URI (data:image/...)" } },
    };
  }
  return { imageDataUrl };
}

export async function startGeneration(apiKey, payload) {
  const checked = requireImageDataUrl(payload);
  if (checked.error) return checked.error;
  const { imageDataUrl } = checked;

  const upstream = await fetch(`${XAI_BASE}/v1/videos/generations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: payload.model || "grok-imagine-video-1.5-lite",
      prompt: payload.prompt || DEFAULT_PROMPT,
      image: { url: imageDataUrl },
      duration: Number(payload.duration) || 8,
      resolution: payload.resolution || "720p",
    }),
  });

  const text = await upstream.text();
  const parsed = parseUpstreamJson(text);
  if (!parsed.ok) return parsed.result;
  const { data } = parsed;

  if (!upstream.ok) {
    return {
      status: upstream.status,
      body: {
        error: data.error?.message || data.message || data.error || "x.ai error",
        detail: data,
      },
    };
  }

  return { status: 200, body: data };
}

/**
 * Image edit: uploaded photo + optional public reference URL (style/scene).
 */
export async function startImageEdit(apiKey, payload) {
  const checked = requireImageDataUrl(payload);
  if (checked.error) return checked.error;
  const { imageDataUrl } = checked;

  const prompt = payload.prompt || DEFAULT_PROMPT;
  const referenceUrl =
    typeof payload.referenceUrl === "string" && payload.referenceUrl.startsWith("https://")
      ? payload.referenceUrl
      : "";

  const body = {
    model: payload.imageModel || payload.model || "grok-imagine-image-2.0",
    prompt,
    n: 1,
    response_format: "url",
  };

  if (referenceUrl) {
    body.images = [{ url: imageDataUrl }, { url: referenceUrl }];
  } else {
    body.image = { url: imageDataUrl };
  }

  const upstream = await fetch(`${XAI_BASE}/v1/images/edits`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const text = await upstream.text();
  const parsed = parseUpstreamJson(text);
  if (!parsed.ok) return parsed.result;
  const { data } = parsed;

  if (!upstream.ok) {
    return {
      status: upstream.status,
      body: {
        error: data.error?.message || data.message || data.error || "x.ai error",
        detail: data,
      },
    };
  }

  const imageUrl = data.data?.[0]?.url || data.url || data.image?.url;
  return {
    status: 200,
    body: {
      ...data,
      image: imageUrl ? { url: imageUrl } : data.image,
    },
  };
}

export async function pollStatus(apiKey, requestId) {
  if (!requestId) {
    return { status: 400, body: { error: "Parametro id obbligatorio" } };
  }

  const upstream = await fetch(`${XAI_BASE}/v1/videos/${encodeURIComponent(requestId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  const text = await upstream.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      status: 502,
      body: { error: "Risposta non valida da x.ai", detail: text.slice(0, 300) },
    };
  }

  if (!upstream.ok) {
    return {
      status: upstream.status,
      body: {
        error: data.error?.message || data.message || data.error || "Errore x.ai",
        detail: data,
      },
    };
  }

  return { status: 200, body: data };
}
