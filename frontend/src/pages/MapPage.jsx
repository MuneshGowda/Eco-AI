import { useEffect, useMemo, useState } from "react";
import { Globe, Search } from "lucide-react";
import usePollution from "../hooks/usePollution.js";
import { searchLocations } from "../services/geocodingService.js";
import MapView from "../components/MapView.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import AiInsight from "../components/AiInsight.jsx";
import Loading from "../components/Loading.jsx";
import { RISK_COLORS } from "../services/pollutionService.js";

export default function MapPage() {
  const { points, loading } = usePollution();
  const [risk, setRisk] = useState("All");
  const [ocean, setOcean] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const [geoQuery, setGeoQuery] = useState("");
  const [geoResults, setGeoResults] = useState([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [flyTarget, setFlyTarget] = useState(null);

  const oceans = useMemo(() => ["All", ...new Set(points.map((p) => p.ocean))], [points]);
  const filtered = useMemo(
    () =>
      points.filter(
        (p) =>
          (risk === "All" || p.risk_level === risk) &&
          (ocean === "All" || p.ocean === ocean) &&
          p.name.toLowerCase().includes(search.toLowerCase())
      ),
    [points, risk, ocean, search]
  );

  useEffect(() => {
    const q = geoQuery.trim();
    if (q.length < 2) {
      setGeoResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setGeoLoading(true);
      searchLocations(q, ctrl.signal)
        .then(setGeoResults)
        .catch(() => {})
        .finally(() => setGeoLoading(false));
    }, 350);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [geoQuery]);

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Ocean map</h1>
        <p className="text-abyss/60">
          Real satellite, ocean bathymetry, and nautical layers. Click any ocean point to inspect or simulate drift.
        </p>
      </div>

      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative text-sm">
          <span className="mb-1 flex items-center gap-1 text-abyss/60">
            <Globe size={13} /> Jump to real place (world search)
          </span>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-3 text-abyss/40" />
            <input
              className="input pl-8"
              value={geoQuery}
              onChange={(e) => setGeoQuery(e.target.value)}
              placeholder="e.g. Mediterranean, Chennai, Tokyo"
            />
          </div>
          {(geoLoading || geoResults.length > 0) && (
            <div className="absolute left-0 right-0 top-full z-[600] mt-1 max-h-52 overflow-y-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-abyss/10">
              {geoLoading && <p className="px-3 py-2 text-xs text-abyss/50">Searching world map…</p>}
              {geoResults.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => {
                    setFlyTarget({ lat: place.lat, lng: place.lng, zoom: 6, ts: Date.now() });
                    setGeoQuery(place.shortName);
                    setGeoResults([]);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-mist"
                >
                  <span className="block truncate font-medium text-abyss">{place.shortName}</span>
                  <span className="block truncate text-[11px] text-abyss/50">{place.name}</span>
                </button>
              ))}
            </div>
          )}
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-abyss/60">Filter sites by name</span>
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Bay of Bengal" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-abyss/60">Risk level</span>
          <select className="input" value={risk} onChange={(e) => setRisk(e.target.value)}>
            {["All", "High", "Medium", "Low"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-abyss/60">Ocean</span>
          <select className="input" value={ocean} onChange={(e) => setOcean(e.target.value)}>
            {oceans.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-3 xl:col-span-2">
          <MapView
            points={filtered}
            selected={selected}
            flyTarget={flyTarget}
            onSelect={(p) => {
              setSelected(p);
              setFlyTarget({ lat: p.latitude, lng: p.longitude, zoom: 5, ts: Date.now() });
            }}
            defaultLayer="satellite"
            className="h-[380px] sm:h-[560px]"
          />
          <div className="flex flex-wrap items-center gap-4 px-2 pb-1 pt-3 text-xs text-abyss/60">
            {Object.entries(RISK_COLORS).map(([k, c]) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full" style={{ background: c }} /> {k}
              </span>
            ))}
            <span className="ml-auto">
              {filtered.length} of {points.length} sites
            </span>
          </div>
        </div>

        <div className="space-y-6">
          <AiInsight point={selected} />
          <div className="card max-h-[420px] overflow-y-auto">
            <h2 className="mb-2 text-lg font-bold">Sites</h2>
            {filtered.length === 0 && <p className="text-sm text-abyss/60">No sites match. Clear a filter to see more.</p>}
            <ul className="divide-y divide-abyss/5">
              {filtered.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => {
                      setSelected(p);
                      setFlyTarget({ lat: p.latitude, lng: p.longitude, zoom: 5, ts: Date.now() });
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-mist ${
                      selected?.id === p.id ? "bg-mist" : ""
                    }`}
                  >
                    <span className="truncate text-sm">{p.name}</span>
                    <RiskBadge level={p.risk_level} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
