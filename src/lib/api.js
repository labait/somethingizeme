async function parseError(response) {
  try {
    const data = await response.json();
    return data.error || data.message || `Errore API (${response.status})`;
  } catch {
    return `Errore API (${response.status})`;
  }
}

export async function fetchAppConfig() {
  const response = await fetch("/config", {
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}

export async function startVideoGeneration(payload) {
  const response = await fetch("/api/generate-video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}

export async function getVideoStatus(requestId) {
  const response = await fetch(`/api/video-status?id=${encodeURIComponent(requestId)}`);

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}
