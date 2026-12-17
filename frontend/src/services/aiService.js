import { supabase } from "./supabase.js";
import { compass } from "./predictionEngine.js";
import { getAgentConfig } from "./aiAgentService.js";

// Built-in explanation: always works, even with no API keys.
export function localExplanation(p, prediction) {
  const level =
    p.risk_level === "High"
      ? "a high level of microplastic pollution"
      : p.risk_level === "Medium"
      ? "a moderate level of microplastic pollution"
      : "a low level of microplastic pollution";
  const lines = [
    `${p.name} in the ${p.ocean} shows ${level}, at about ${p.concentration} particles per cubic metre.`,
    `The main source is likely ${p.source.toLowerCase()}. The local current flows ${compass(
      p.current_direction
    )} at ${p.current_speed} m/s.`,
  ];
  if (prediction) {
    const dir = prediction.mode === "forward" ? "carried towards" : "traced back from";
    lines.push(
      `Over ${prediction.days} days, particles could be ${dir} a point about ${prediction.totalKm.toLocaleString()} km away.`
    );
  }
  lines.push(
    "Limits: this model uses a single current speed and direction. Real drift also depends on wind, waves and seasonal change."
  );
  return lines.join(" ");
}

function buildPrompt(p, prediction) {
  return `Explain this ocean microplastic site in 4 short sentences for a general audience.
Site: ${p.name} (${p.ocean}), ${p.concentration} particles/m3, risk ${p.risk_level}.
Likely source: ${p.source}. Current: ${p.current_speed} m/s, bearing ${p.current_direction} degrees.
${prediction ? `Drift prediction: ${prediction.mode}, ${prediction.days} days, about ${prediction.totalKm} km.` : ""}
End with one sentence on the limits of this estimate.`;
}

// Calls Supabase Edge Function, configured OpenAI/Gemini key, or falls back to built-in text.
export async function explainPollution(p, prediction) {
  const cfg = getAgentConfig();
  const prompt = buildPrompt(p, prediction);

  if (cfg.apiKey && (cfg.provider === "openai" || (cfg.provider === "auto" && cfg.apiKey.startsWith("sk-")))) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: prompt }], max_tokens: 220 }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) return { text, source: "OpenAI" };
      }
    } catch {
      /* fall through */
    }
  }

  if (cfg.apiKey && (cfg.provider === "gemini" || (cfg.provider === "auto" && !cfg.apiKey.startsWith("sk-")))) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.map((pt) => pt.text || "").join("").trim();
        if (text) return { text, source: "Gemini" };
      }
    } catch {
      /* fall through */
    }
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke("ai-explain", {
        body: { point: p, prediction: prediction && { mode: prediction.mode, days: prediction.days, totalKm: prediction.totalKm } },
      });
      if (!error && data?.explanation) return { text: data.explanation, source: "OpenAI" };
    } catch (_) {
      /* fall through */
    }
  }
  return { text: localExplanation(p, prediction), source: "Built-in" };
}
