import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { explainPollution } from "../services/aiService.js";

export default function AiInsight({ point, prediction }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!point) return;
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      explainPollution(point, prediction)
        .then((r) => {
          if (alive) setResult(r);
        })
        .catch(() => {
          if (alive) setResult({ text: "Unable to generate explanation right now.", source: "Fallback" });
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 250);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [point, prediction]);

  return (
    <div className="card bg-abyss text-white ring-0">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <Sparkles size={18} className="text-glass" /> AI explanation
        </h3>
        {result && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/70">{result.source}</span>}
      </div>
      {!point && <p className="text-sm text-white/60">Select a site to get a plain-language explanation.</p>}
      {point && loading && <p className="text-sm text-white/60">Writing explanation…</p>}
      {point && !loading && result && <p className="text-sm leading-relaxed text-white/85">{result.text}</p>}
    </div>
  );
}
