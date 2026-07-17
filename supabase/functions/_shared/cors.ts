function configuredOrigins() {
  return (Deno.env.get("ALLOWED_ORIGINS") ?? "http://localhost:5500,http://127.0.0.1:5500")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function corsHeaders(request: Request) {
  const origins = configuredOrigins();
  const requestOrigin = request.headers.get("origin");
  const allowedOrigin = requestOrigin && origins.includes(requestOrigin)
    ? requestOrigin
    : origins[0];

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "content-type, apikey, x-puzzlecam-token",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function isAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || configuredOrigins().includes(origin);
}
