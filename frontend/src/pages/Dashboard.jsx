import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, AlertTriangle, Droplets, Activity, Download, Bot } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, CartesianGrid } from "recharts";
import usePollution from "../hooks/usePollution.js";
import { summarize } from "../services/pollutionService.js";
import { exportCSV, exportJSON } from "../services/exportService.js";
import StatCard from "../components/StatCard.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import MapView from "../components/MapView.jsx";
import AiInsight from "../components/AiInsight.jsx";
import Loading from "../components/Loading.jsx";

export default function Dashboard() {
  const { points, loading } = usePollution();
  const stats = useMemo(() => summarize(points), [points]);
  const top = useMemo(() => [...points].sort((a, b) => b.concentration - a.concentration).slice(0, 5), [points]);
  const [selected, setSelected] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const focus = selected ?? top[0];

  if (loading) return <Loading />;

  const selectHotspot = (p) => {
    setSelected(p);
    setFlyTarget({ lat: p.latitude, lng: p.longitude, zoom: 4, ts: Date.now() });
  };

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-abyss px-6 py-8 text-white sm:px-10 sm:py-10">
        <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-[200%] wave-drift opacity-30" viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 50 Q150 0 300 50 T600 50 T900 50 T1200 50 V100 H0Z" fill="#0E7C86" />
        </svg>
        <div className="relative max-w-2xl">
          <h1 className="text-3xl font-bold leading-tight sm:text-5xl">Follow the plastic across the ocean.</h1>
          <p className="mt-3 max-w-xl text-white/70">
            Track {stats.total} pollution sites on real satellite & ocean maps, predict particle drift, and query the AI agent.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/agent" className="btn bg-glass text-abyss hover:bg-white">
              <Bot size={16} /> Ask AI Agent
            </Link>
            <Link to="/prediction" className="btn bg-white/10 text-white hover:bg-white/20">Predict drift</Link>
            <Link to="/map" className="btn bg-white/10 text-white hover:bg-white/20">Open ocean map</Link>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={MapPin} label="Pollution locations" value={stats.total} hint={`Across ${stats.byOcean.length} ocean regions`} />
        <StatCard icon={AlertTriangle} label="High-risk sites" value={stats.high} hint="700+ particles per m³" tone="coral" />
        <StatCard icon={Droplets} label="Average concentration" value={stats.avg} hint="particles per m³" tone="buoy" />
        <StatCard icon={Activity} label="Latest monthly average" value={stats.trend.at(-1)?.average} hint={`Month: ${stats.trend.at(-1)?.month ?? "—"}`} />
      </section>

      {/* Map + hotspots */}
      <section className="grid gap-6 xl:grid-cols-3">
        <div className="card p-3 xl:col-span-2">
          <MapView
            points={points}
            selected={focus}
            flyTarget={flyTarget}
            autoFly={false}
            onSelect={selectHotspot}
            defaultLayer="satellite"
            className="h-[340px] sm:h-[440px]"
          />
        </div>
        <div className="space-y-6">
          <div className="card">
            <h2 className="mb-3 text-lg font-bold">Top hotspots</h2>
            <ul className="divide-y divide-abyss/5">
              {top.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => selectHotspot(p)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-mist ${focus?.id === p.id ? "bg-mist" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      <span className="text-xs text-abyss/50">{p.concentration} particles/m³</span>
                    </span>
                    <RiskBadge level={p.risk_level} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <AiInsight point={focus} />
        </div>
      </section>

      {/* Charts */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-4 text-lg font-bold">Average pollution by ocean</h2>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byOcean}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#06202B14" />
                <XAxis dataKey="ocean" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="average" fill="#0E7C86" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <h2 className="mb-4 text-lg font-bold">Six-month trend</h2>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.trend}>
                <defs>
                  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F2994A" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#F2994A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#06202B14" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} domain={["auto", "auto"]} />
                <Tooltip />
                <Area type="monotone" dataKey="average" stroke="#C9731F" strokeWidth={2} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Export the dataset</h2>
          <p className="text-sm text-abyss/60">Download all {stats.total} sites for your own analysis.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => exportCSV(points)}><Download size={16} /> CSV</button>
          <button className="btn-ghost" onClick={() => exportJSON(points)}><Download size={16} /> JSON</button>
        </div>
      </section>
    </div>
  );
}
