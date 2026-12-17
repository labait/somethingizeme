export class ApiError extends Error {
  constructor(message, { status, body, url, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.url = url;
  }
}

async function parseError(response) {
  const fallback = `API error (${response.status} ${response.statusText || ""})`.trim();
  let body = null;
  try {
    body = await response.json();
  } catch {
    try {
      const text = await response.text();
      body = text ? { raw: text.slice(0, 2000) } : null;
    } catch {
      body = null;
    }
  }

  const message =
    body?.error?.message ||
    (typeof body?.error === "string" ? body.error : null) ||
    body?.message ||
    fallback;

  return new ApiError(message, {
    status: response.status,
    body,
    url: response.url,
  });
}

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (err) {
    throw new ApiError(err?.message || "Network request failed", {
      url,
      cause: err,
    });
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  try {
    return await response.json();
  } catch (err) {
    throw new ApiError("Invalid JSON in API response", {
      status: response.status,
      url: response.url,
      cause: err,
    });
  }
}

export async function fetchAppConfig() {
  return requestJson("/config", { credentials: "same-origin" });
}

export async function startVideoGeneration(payload) {
  return requestJson("/api/generate-video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
}

export async function startImageGeneration(payload) {
  return requestJson("/api/generate-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
}

export async function getVideoStatus(requestId) {
  return requestJson(`/api/video-status?id=${encodeURIComponent(requestId)}`);
}

export async function getImageStatus(requestId) {
  return requestJson(`/api/image-status?id=${encodeURIComponent(requestId)}`);
}
