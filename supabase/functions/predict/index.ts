// Supabase Edge Function: server-side drift prediction (same maths as the frontend engine).
// Deploy: supabase functions deploy predict
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const normLng = (l: number) => ((l + 540) % 360) - 180;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function parseFiniteNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return NaN;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function move(lat: number, lng: number, bearing: number, km: number) {
  const b = rad(bearing), dr = km / R, p1 = rad(lat), l1 = rad(lng);
  const sinP2 = Math.max(-1, Math.min(1, Math.sin(p1) * Math.cos(dr) + Math.cos(p1) * Math.sin(dr) * Math.cos(b)));
  const p2 = Math.asin(sinP2);
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(p1), Math.cos(dr) - Math.sin(p1) * Math.sin(p2));
  return { lat: deg(p2), lng: normLng(deg(l2)) };
}

function unwrapLng(prevLng: number, nextLng: number) {
  let delta = nextLng - prevLng;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return prevLng + delta;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed. Use POST." }, 405);

  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "Request body must be a JSON object" }, 400);
    }

    const input = body as Record<string, unknown>;
    const latitude = parseFiniteNumber(input.latitude);
    const longitude = parseFiniteNumber(input.longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return jsonResponse({ error: "Valid latitude and longitude are required" }, 400);
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return jsonResponse({ error: "latitude must be between -90 and 90, longitude between -180 and 180" }, 400);
    }

    const rawSpeed = input.speed === undefined || input.speed === null ? 0.3 : parseFiniteNumber(input.speed);
    if (!Number.isFinite(rawSpeed) || rawSpeed < 0) {
      return jsonResponse({ error: "speed must be a non-negative finite number" }, 400);
    }
    const speed = rawSpeed;

    const rawDirection = input.direction === undefined || input.direction === null ? 0 : parseFiniteNumber(input.direction);
    if (!Number.isFinite(rawDirection)) {
      return jsonResponse({ error: "direction must be a finite number" }, 400);
    }
    const direction = ((rawDirection % 360) + 360) % 360;

    if (input.mode !== undefined && input.mode !== null && input.mode !== "forward" && input.mode !== "backward") {
      return jsonResponse({ error: 'mode must be "forward" or "backward"' }, 400);
    }
    const mode = input.mode === "backward" ? "backward" : "forward";

    const rawDays = input.days === undefined || input.days === null ? 30 : parseFiniteNumber(input.days);
    if (!Number.isFinite(rawDays)) {
      return jsonResponse({ error: "days must be a finite number" }, 400);
    }
    const days = Math.max(1, Math.min(180, Math.round(rawDays)));

    const bearing = mode === "forward" ? direction : (direction + 180) % 360;
    const kmPerDay = speed * 86.4;
    let cur = { lat: latitude, lng: longitude };
    const path = [{ day: 0, ...cur, wrappedLng: normLng(cur.lng), confidence: 100 }];

    for (let d = 1; d <= days; d++) {
      const next = move(cur.lat, cur.lng, bearing + Math.sin(d * 1.3 + latitude) * 8, kmPerDay);
      cur = { lat: next.lat, lng: unwrapLng(cur.lng, next.lng) };
      path.push({
        day: d,
        ...cur,
        wrappedLng: normLng(cur.lng),
        confidence: Math.max(25, Math.round(100 - d * 1.6)),
      });
    }

    const last = path[path.length - 1];
    return jsonResponse({
      mode,
      days,
      path,
      totalKm: Math.round(kmPerDay * days),
      endpoint: last,
      confidence: last.confidence,
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Invalid request" }, 400);
  }
});
