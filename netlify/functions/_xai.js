export const XAI_BASE = "https://api.x.ai";

export const DEFAULT_PROMPT =
  "Transform this person into a cheerful Christmas elf dancing joyfully in a cozy snowy workshop. Green elf hat with a gold bell, striped red-and-green outfit, warm fairy lights, soft snowfall, playful festive motion, cinematic holiday look.";

export function jsonResponse(status, body) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function startGeneration(apiKey, payload) {
  const imageDataUrl = payload.imageDataUrl || payload.image?.url;
  if (!imageDataUrl || typeof imageDataUrl !== "string") {
    return { status: 400, body: { error: "imageDataUrl obbligatoria" } };
  }
  if (!imageDataUrl.startsWith("data:image/")) {
    return { status: 400, body: { error: "L'immagine deve essere un data URI (data:image/...)" } };
  }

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
