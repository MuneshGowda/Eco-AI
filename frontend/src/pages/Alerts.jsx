import { useMemo, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import usePollution from "../hooks/usePollution.js";
import RiskBadge from "../components/RiskBadge.jsx";
import Loading from "../components/Loading.jsx";

export default function Alerts() {
  const { points, loading } = usePollution();
  const [threshold, setThreshold] = useState(700);
  const alerts = useMemo(
    () => points.filter((p) => p.concentration >= threshold).sort((a, b) => b.concentration - a.concentration),
    [points, threshold]
  );

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Alerts</h1>
        <p className="text-abyss/60">Sites at or above your chosen concentration.</p>
      </div>

      <div className="card">
        <label className="block text-sm">
          <span className="mb-1 flex justify-between text-abyss/60"><span>Alert threshold</span><b className="text-abyss">{threshold} particles/m³</b></span>
          <input type="range" min="300" max="950" step="10" value={threshold} onChange={(e) => setThreshold(+e.target.value)} className="w-full accent-tide" />
        </label>
        <p className="mt-2 flex items-center gap-2 text-sm">
          <BellRing size={16} className="text-coral" /> {alerts.length} active alert{alerts.length === 1 ? "" : "s"}
        </p>
      </div>

      {alerts.length === 0 ? (
        <div className="card text-center text-abyss/60"><Bell className="mx-auto mb-2" /> No sites above this threshold. Lower it to see more.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {alerts.map((p) => (
            <article key={p.id} className="card">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold">{p.name}</h3>
                <RiskBadge level={p.risk_level} />
              </div>
              <p className="mt-2 font-display text-3xl font-bold">{p.concentration}</p>
              <p className="text-xs text-abyss/50">particles/m³ · {p.ocean} · {p.source}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
