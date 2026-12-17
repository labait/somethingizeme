import { pollImageStatus } from "./_xai.js";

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

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    return netlifyJson(500, {
      error: "XAI_API_KEY is not configured. Set it in Netlify environment variables.",
    });
  }

  const requestId = event.queryStringParameters?.id;

  try {
    const result = await pollImageStatus(apiKey, requestId);
    return netlifyJson(result.status, result.body);
  } catch (err) {
    return netlifyJson(502, { error: err.message || "Network error talking to x.ai" });
  }
}
