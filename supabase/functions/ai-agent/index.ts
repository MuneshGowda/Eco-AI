// Supabase Edge Function: server-side conversational AI Agent using OpenAI + Supabase data.
// Deploy: supabase functions deploy ai-agent
// Secret: supabase secrets set OPENAI_API_KEY=sk-...
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

    const { messages = [] } = await req.json();
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
    const sb = supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey) : null;

    let contextSummary = "";
    if (sb) {
      const { data } = await sb.from("pollution_points").select("id,name,ocean,concentration,risk_level,source").order("concentration", { ascending: false }).limit(15);
      if (data?.length) {
        contextSummary = `\nTop database sites:\n${JSON.stringify(data)}`;
      }
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are Eco-AI Ocean Agent, a marine microplastic analyst. Answer concisely using the provided site data and clearly state model limitations." +
              contextSummary,
          },
          ...messages.slice(-8),
        ],
        max_tokens: 500,
      }),
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `OpenAI error (${res.status})` }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content ?? null;

    return new Response(JSON.stringify({ reply, provider: "Supabase AI Agent" }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected error" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
