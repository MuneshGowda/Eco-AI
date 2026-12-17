import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Send, Settings, Wrench, ChevronDown, ChevronUp, Sparkles, Compass, RotateCcw } from "lucide-react";
import usePollution from "../hooks/usePollution.js";
import { getAgentConfig, saveAgentConfig, runAiAgentTurn } from "../services/aiAgentService.js";
import MapView from "../components/MapView.jsx";
import Loading from "../components/Loading.jsx";

const STARTERS = [
  "Compare average pollution across all oceans",
  "Simulate 45-day forward drift for Great Pacific Garbage Patch",
  "Find high-risk sites near Chennai, India",
  "Summarize pending citizen observations",
];

function FormattedText({ text }) {
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {text.split("\n").map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i}>
            {parts.map((part, j) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={j} className="font-semibold">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export default function AgentPage() {
  const { points, loading } = usePollution();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content:
        "I'm the **Eco-AI Ocean Agent**. I can query the 100-site microplastic dataset, geocode any real coastline or city, simulate forward/backward particle drift on the map, and inspect or log citizen observations. Ask me anything!",
      provider: "Ready",
      toolLog: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [config, setConfig] = useState(() => getAgentConfig());
  const [expandedTools, setExpandedTools] = useState({});
  const [mapState, setMapState] = useState({ points: null, selected: null, path: null, flyTarget: null });
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  if (loading) return <Loading />;

  const activeMapPoints = mapState.points ?? points;

  const sendPrompt = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg = { id: crypto.randomUUID(), role: "user", content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const res = await runAiAgentTurn({ messages: nextHistory, points });
      const assistantMsg = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: res.reply,
        provider: res.provider,
        toolLog: res.toolLog || [],
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (res.mapAction?.type === "drift") {
        setMapState({
          points: [res.mapAction.point],
          selected: res.mapAction.point,
          path: res.mapAction.prediction.path,
          flyTarget: null,
          driftMeta: { point: res.mapAction.point, prediction: res.mapAction.prediction },
        });
      } else if (res.mapAction?.type === "sites") {
        setMapState({
          points: res.mapAction.sites,
          selected: res.mapAction.selected,
          path: null,
          flyTarget: res.mapAction.flyTarget,
        });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Agent error: ${err instanceof Error ? err.message : "Unable to complete request."}`,
          provider: "Error",
          toolLog: [],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    saveAgentConfig(config);
    setShowSettings(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold">
            <Bot className="text-tide" size={28} /> AI Ocean Agent
          </h1>
          <p className="text-abyss/60">
            Autonomous tool-using assistant connected to live pollution data, world geocoding, and drift simulation.
          </p>
        </div>
        <button type="button" onClick={() => setShowSettings((s) => !s)} className="btn-ghost">
          <Settings size={16} /> Agent settings ({config.apiKey ? config.provider.toUpperCase() : "Local Tools"})
        </button>
      </div>

      {showSettings && (
        <form onSubmit={handleSaveSettings} className="card grid gap-4 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block text-abyss/60">LLM Provider</span>
            <select
              className="input"
              value={config.provider}
              onChange={(e) => setConfig({ ...config, provider: e.target.value })}
            >
              <option value="auto">Auto (detect key or Local Tools)</option>
              <option value="openai">OpenAI (gpt-4o-mini)</option>
              <option value="gemini">Google Gemini (2.5 Flash)</option>
              <option value="local">Local Tool Agent (no API key)</option>
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-abyss/60">API Key (stored in browser session only, optional)</span>
            <div className="flex gap-2">
              <input
                type="password"
                className="input"
                value={config.apiKey}
                onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                placeholder="sk-... (OpenAI) or AIza... (Gemini) — leave blank for built-in tool agent"
              />
              <button type="submit" className="btn-primary shrink-0">
                Save
              </button>
            </div>
          </label>
        </form>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Chat Column */}
        <div className="card flex h-[620px] flex-col p-0 xl:col-span-7">
          <div className="flex flex-wrap gap-2 border-b border-abyss/5 px-4 py-3">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendPrompt(s)}
                disabled={busy}
                className="rounded-full bg-mist px-3 py-1 text-xs font-medium text-abyss/80 transition hover:bg-tide-100 hover:text-tide-600"
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                    m.role === "user" ? "bg-tide text-white" : "bg-mist text-abyss"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] opacity-70">
                    {m.role === "assistant" ? <Sparkles size={12} /> : null}
                    <span>{m.role === "user" ? "You" : m.provider || "Agent"}</span>
                  </div>
                  <FormattedText text={m.content} />

                  {m.toolLog?.length > 0 && (
                    <div className="mt-3 border-t border-abyss/10 pt-2">
                      <button
                        type="button"
                        onClick={() => setExpandedTools((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                        className="flex items-center gap-1.5 text-[11px] font-medium text-tide-600"
                      >
                        <Wrench size={12} />
                        {m.toolLog.length} tool call{m.toolLog.length > 1 ? "s" : ""} executed
                        {expandedTools[m.id] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>
                      {expandedTools[m.id] && (
                        <div className="mt-2 space-y-1.5">
                          {m.toolLog.map((t, idx) => (
                            <div key={idx} className="rounded-xl bg-white p-2 text-[11px] text-abyss/80 ring-1 ring-abyss/5">
                              <p className="font-mono font-semibold text-tide-600">
                                {t.tool}({JSON.stringify(t.args)})
                              </p>
                              <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap text-[10px] text-abyss/60">
                                {JSON.stringify(t.result, null, 2)}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-mist px-4 py-3 text-sm text-abyss/60">
                  Running ocean tools & reasoning…
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="flex gap-2 border-t border-abyss/5 p-3"
          >
            <input
              className="input flex-1"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask the AI agent to analyze sites, find places, or simulate drift…"
              disabled={busy}
            />
            <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">
              <Send size={16} /> Send
            </button>
          </form>
        </div>

        {/* Live Agent Map Column */}
        <div className="space-y-4 xl:col-span-5">
          <div className="card p-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-sm font-bold">Live Agent Map</h2>
              <div className="flex items-center gap-2">
                {mapState.driftMeta?.point?.id && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/prediction?siteId=${mapState.driftMeta.point.id}&mode=${mapState.driftMeta.prediction.mode}&days=${mapState.driftMeta.prediction.days}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-tide-100 px-2 py-1 text-xs font-medium text-tide-600 hover:bg-tide hover:text-white"
                  >
                    <Compass size={12} /> Open in Predictor
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMapState({ points: null, selected: null, path: null, flyTarget: null })}
                  className="inline-flex items-center gap-1 rounded-lg bg-mist px-2 py-1 text-xs text-abyss/70 hover:bg-tide-100"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>
            </div>
            <MapView
              points={activeMapPoints}
              selected={mapState.selected}
              path={mapState.path}
              flyTarget={mapState.flyTarget}
              autoFly={false}
              defaultLayer="satellite"
              className="h-[480px] lg:h-[540px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
