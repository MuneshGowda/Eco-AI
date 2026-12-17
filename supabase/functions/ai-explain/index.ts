// Supabase Edge Function: explains a pollution site using OpenAI.
// Deploy:  supabase functions deploy ai-explain
// Secret:  supabase secrets set OPENAI_API_KEY=sk-...
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY is not configured" }), {
        status: 503,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { point, prediction } = await req.json();
    if (!point?.name) {
      return new Response(JSON.stringify({ error: "Missing point payload" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const prompt = `Explain this ocean microplastic site in 4 short sentences for a general audience.
Site: ${point.name} (${point.ocean}), ${point.concentration} particles/m3, risk ${point.risk_level}.
Likely source: ${point.source}. Current: ${point.current_speed} m/s, bearing ${point.current_direction} degrees.
${prediction ? `Drift prediction: ${prediction.mode}, ${prediction.days} days, about ${prediction.totalKm} km.` : ""}
End with one sentence on the limits of this estimate.`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 250,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return new Response(JSON.stringify({ error: `OpenAI error (${res.status})`, details: errText }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    const explanation = data.choices?.[0]?.message?.content ?? null;

    return new Response(JSON.stringify({ explanation }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected error" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
