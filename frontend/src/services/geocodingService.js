// Real place/coastline geocoding via OpenStreetMap Nominatim (no API key required).
export async function searchLocations(query, signal) {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  return data.map((item) => ({
    id: item.place_id,
    name: item.display_name,
    shortName: item.display_name.split(",").slice(0, 2).join(","),
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type,
  }));
}
