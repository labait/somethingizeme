export const XAI_BASE = "https://api.x.ai";

export const DEFAULT_PROMPT =
  "Transform this person into a cheerful Christmas elf dancing joyfully in a cozy snowy workshop. Green elf hat with a gold bell, striped red-and-green outfit, warm fairy lights, soft snowfall, playful festive motion, cinematic holiday look.";

export function jsonResponse(status, body) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function parseUpstreamJson(text, httpStatus = 502) {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    const detail = String(text || "").slice(0, 500);
    return {
      ok: false,
      result: {
        status: httpStatus >= 400 ? httpStatus : 502,
        body: {
          error: detail || "Invalid response from x.ai",
          detail,
        },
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
 * Image edit (deferred): returns request_id quickly so Netlify does not 504
 * while xAI renders. Poll with pollImageStatus.
 */
export async function startImageEdit(apiKey, payload) {
  const checked = requireImageDataUrl(payload);
  if (checked.error) return checked.error;
  const { imageDataUrl } = checked;

  let prompt = payload.prompt || DEFAULT_PROMPT;
  const referenceUrl =
    typeof payload.referenceUrl === "string" &&
    payload.referenceUrl.startsWith("https://") &&
    /\.(jpe?g|png|webp)(\?|$)/i.test(payload.referenceUrl)
      ? payload.referenceUrl
      : "";

  const body = {
    model: payload.imageModel || payload.model || "grok-imagine-image-2.0",
    prompt,
    n: 1,
    response_format: "url",
    deferred: true,
  };

  if (referenceUrl) {
    body.images = [{ url: imageDataUrl }, { url: referenceUrl }];
    body.prompt = `${prompt}\n\n<input>IMAGE_0 is the uploaded photo of the people to transform. IMAGE_1 is the single GTA style/scene reference to match for wardrobe, lighting, palette, and rendering.</input>`;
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
      request_id: data.request_id || data.id,
      image: imageUrl ? { url: imageUrl } : data.image,
    },
  };
}

export async function pollStatus(apiKey, requestId) {
  if (!requestId) {
    return { status: 400, body: { error: "Missing id parameter" } };
  }

  const upstream = await fetch(`${XAI_BASE}/v1/videos/${encodeURIComponent(requestId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  const text = await upstream.text();
  const parsed = parseUpstreamJson(text);
  if (!parsed.ok) return parsed.result;
  const { data } = parsed;

  // 202 = still pending for some deferred APIs; treat as OK with status pending
  if (!upstream.ok && upstream.status !== 202) {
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

export async function pollImageStatus(apiKey, requestId) {
  if (!requestId) {
    return { status: 400, body: { error: "Missing id parameter" } };
  }

  const upstream = await fetch(`${XAI_BASE}/v1/images/${encodeURIComponent(requestId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  const text = await upstream.text();

  // xAI often returns plain-text 404 for a short window after deferred submit,
  // before the job is registered. Treat that as pending so the client keeps polling.
  if (upstream.status === 404) {
    return {
      status: 200,
      body: {
        request_id: requestId,
        status: "pending",
        note: "Deferred image job not visible yet on x.ai; still waiting.",
      },
    };
  }

  const parsed = parseUpstreamJson(text, upstream.status);
  if (!parsed.ok) return parsed.result;
  const { data } = parsed;

  if (!upstream.ok && upstream.status !== 202) {
    return {
      status: upstream.status,
      body: {
        error:
          data.error?.message ||
          data.message ||
          (typeof data.error === "string" ? data.error : null) ||
          "x.ai error",
        detail: data,
      },
    };
  }

  const imageUrl = data.data?.[0]?.url || data.url || data.image?.url;
  const failedMessage = data.error?.message || (typeof data.error === "string" ? data.error : null);

  return {
    status: 200,
    body: {
      ...data,
      status: data.status || (upstream.status === 202 ? "pending" : imageUrl ? "done" : "pending"),
      image: imageUrl ? { url: imageUrl } : data.image,
      error: failedMessage || data.error,
    },
  };
}
