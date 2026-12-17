function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJSON(points) {
  download("eco-ai-pollution.json", JSON.stringify(points, null, 2), "application/json");
}

export function exportCSV(points) {
  const cols = ["id", "name", "ocean", "latitude", "longitude", "concentration", "risk_level", "source", "current_speed", "current_direction", "last_updated"];
  const rows = points.map((p) => cols.map((c) => `"${String(p[c] ?? "").replace(/"/g, '""')}"`).join(","));
  download("eco-ai-pollution.csv", [cols.join(","), ...rows].join("\n"), "text/csv");
}
