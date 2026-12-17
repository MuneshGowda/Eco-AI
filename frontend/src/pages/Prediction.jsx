import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Compass, ArrowRight, ArrowLeft } from "lucide-react";
import usePollution from "../hooks/usePollution.js";
import { predictDrift, compass } from "../services/predictionEngine.js";
import MapView from "../components/MapView.jsx";
import AiInsight from "../components/AiInsight.jsx";
import Loading from "../components/Loading.jsx";

export default function Prediction() {
  const { points, loading } = usePollution();
  const [searchParams] = useSearchParams();
  const [id, setId] = useState(1);
  const [customCoord, setCustomCoord] = useState(null);
  const [mode, setMode] = useState("forward");
  const [days, setDays] = useState(30);
  const [speed, setSpeed] = useState(null);
  const [dir, setDir] = useState(null);

  useEffect(() => {
    const qSiteId = searchParams.get("siteId");
    const qLat = searchParams.get("lat");
    const qLng = searchParams.get("lng");
    const qMode = searchParams.get("mode");
    const qDays = searchParams.get("days");

    if (qMode === "forward" || qMode === "backward") setMode(qMode);
    if (qDays && Number.isFinite(Number(qDays))) setDays(Math.max(5, Math.min(90, Number(qDays))));

    if (qLat !== null && qLng !== null && Number.isFinite(Number(qLat)) && Number.isFinite(Number(qLng))) {
      setCustomCoord({
        id: "custom",
        name: `Custom Ocean Point (${Number(qLat).toFixed(2)}°, ${Number(qLng).toFixed(2)}°)`,
        ocean: "Open Ocean",
        latitude: Number(qLat),
        longitude: Number(qLng),
        concentration: 350,
        risk_level: "Medium",
        source: "Custom ocean coordinate",
        current_speed: 0.45,
        current_direction: 90,
      });
      setSpeed(null);
      setDir(null);
    } else if (qSiteId && Number.isFinite(Number(qSiteId))) {
      setCustomCoord(null);
      setId(Number(qSiteId));
      setSpeed(null);
      setDir(null);
    }
  }, [searchParams]);

  const point = customCoord ?? points.find((p) => p.id === Number(id)) ?? points[0];
  const result = useMemo(
    () => (point ? predictDrift(point, mode, days, speed ?? undefined, dir ?? undefined) : null),
    [point, mode, days, speed, dir]
  );

  if (loading || (!point && points.length === 0)) return <Loading />;
  const curSpeed = speed ?? point.current_speed;
  const curDir = dir ?? point.current_direction;

  const pickPoint = (v) => {
    setCustomCoord(null);
    setId(Number(v));
    setSpeed(null);
    setDir(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Drift prediction</h1>
        <p className="text-abyss/60">Forward shows where particles go. Backward shows where they came from.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card space-y-5 xl:col-span-1">
          <label className="block text-sm">
            <span className="mb-1 block text-abyss/60">Starting site</span>
            <select
              className="input"
              value={customCoord ? "custom" : point.id}
              onChange={(e) => {
                if (e.target.value !== "custom") pickPoint(e.target.value);
              }}
            >
              {customCoord && <option value="custom">{customCoord.name}</option>}
              {points.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            {[
              ["forward", "Forward", ArrowRight],
              ["backward", "Backward", ArrowLeft],
            ].map(([m, label, Icon]) => (
              <button key={m} onClick={() => setMode(m)} className={mode === m ? "btn-primary" : "btn-ghost"}>
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          <label className="block text-sm">
            <span className="mb-1 flex justify-between text-abyss/60">
              <span>Time span</span>
              <b className="text-abyss">{days} days</b>
            </span>
            <input type="range" min="5" max="90" value={days} onChange={(e) => setDays(+e.target.value)} className="w-full accent-tide" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 flex justify-between text-abyss/60">
              <span>Current speed</span>
              <b className="text-abyss">{curSpeed} m/s</b>
            </span>
            <input
              type="range"
              min="0.05"
              max="1.5"
              step="0.01"
              value={curSpeed}
              onChange={(e) => setSpeed(+e.target.value)}
              className="w-full accent-tide"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 flex justify-between text-abyss/60">
              <span>Current direction</span>
              <b className="text-abyss">
                {curDir}° {compass(curDir)}
              </b>
            </span>
            <input type="range" min="0" max="359" value={curDir} onChange={(e) => setDir(+e.target.value)} className="w-full accent-tide" />
          </label>
        </div>

        <div className="space-y-6 xl:col-span-2">
          <div className="card p-3">
            <MapView
              points={[point]}
              selected={point}
              path={result.path}
              defaultLayer="ocean"
              allowInspect={false}
              className="h-[360px] sm:h-[460px]"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card">
              <p className="text-sm text-abyss/60">Distance travelled</p>
              <p className="font-display text-2xl font-bold">{result.totalKm.toLocaleString()} km</p>
            </div>
            <div className="card">
              <p className="text-sm text-abyss/60">Heading</p>
              <p className="flex items-center gap-2 font-display text-2xl font-bold">
                <Compass size={20} className="text-tide" />
                {compass(mode === "forward" ? curDir : (curDir + 180) % 360)}
              </p>
            </div>
            <div className="card">
              <p className="text-sm text-abyss/60">Model confidence at end</p>
              <p className="font-display text-2xl font-bold">{result.confidence}%</p>
            </div>
          </div>
          <AiInsight point={point} prediction={result} />
        </div>
      </div>
    </div>
  );
}
