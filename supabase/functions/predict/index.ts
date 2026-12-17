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

function move(lat: number, lng: number, bearing: number, km: number) {
  const b = rad(bearing), dr = km / R, p1 = rad(lat), l1 = rad(lng);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(dr) + Math.cos(p1) * Math.sin(dr) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(p1), Math.cos(dr) - Math.sin(p1) * Math.sin(p2));
  return { lat: deg(p2), lng: normLng(deg(l2)) };
}

function unwrapLng(prevLng: number, nextLng: number) {
  let delta = nextLng - prevLng;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return prevLng + delta;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const body = await req.json();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const speed = Math.max(0, Number(body.speed ?? 0.3));
    const direction = ((Number(body.direction ?? 0) % 360) + 360) % 360;
    const mode = body.mode === "backward" ? "backward" : "forward";
    const days = Math.max(1, Math.min(180, Math.round(Number(body.days ?? 30))));

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return new Response(JSON.stringify({ error: "Valid latitude and longitude are required" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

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
    return new Response(
      JSON.stringify({
        mode,
        days,
        path,
        totalKm: Math.round(kmPerDay * days),
        endpoint: last,
        confidence: last.confidence,
      }),
      { headers: { ...cors, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Invalid request" }), {
      status: 400,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
