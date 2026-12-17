import { summarize } from "./pollutionService.js";
import { predictDrift, distanceKm, compass } from "./predictionEngine.js";
import { searchLocations } from "./geocodingService.js";
import { getObservations, addObservation } from "./storage.js";
import { supabase } from "./supabase.js";

const CONFIG_KEY = "ecoai_agent_config";

export function getAgentConfig() {
  const envOpenAI = import.meta.env.VITE_OPENAI_API_KEY;
  const envGemini = import.meta.env.VITE_GEMINI_API_KEY;
  try {
    const raw = sessionStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        provider: parsed.provider || "auto",
        apiKey: parsed.apiKey || "",
      };
    }
  } catch {
    /* ignore */
  }
  if (envOpenAI) return { provider: "openai", apiKey: envOpenAI };
  if (envGemini) return { provider: "gemini", apiKey: envGemini };
  return { provider: "auto", apiKey: "" };
}

export function saveAgentConfig(cfg) {
  sessionStorage.setItem(
    CONFIG_KEY,
    JSON.stringify({ provider: cfg.provider || "auto", apiKey: (cfg.apiKey || "").trim() })
  );
}

const TOOL_SPECS = [
  {
    name: "query_pollution_sites",
    description: "Search, filter, and rank ocean microplastic monitoring sites from the live dataset.",
    parameters: {
      type: "object",
      properties: {
        ocean: { type: "string", description: "Ocean region filter, e.g. Pacific, Atlantic, Indian, Arctic" },
        risk_level: { type: "string", enum: ["High", "Medium", "Low"], description: "Risk level filter" },
        query: { type: "string", description: "Keyword to match against site name or source" },
        min_concentration: { type: "number", description: "Minimum particles/m3 threshold" },
        limit: { type: "number", description: "Max sites to return (default 8)" },
      },
    },
  },
  {
    name: "compute_ocean_stats",
    description: "Compute aggregate microplastic statistics: totals, high-risk counts, average concentration, by-ocean averages, and 6-month trend.",
    parameters: {
      type: "object",
      properties: {
        ocean: { type: "string", description: "Optional ocean name to restrict stats to one ocean" },
      },
    },
  },
  {
    name: "run_drift_prediction",
    description: "Simulate forward or backward ocean drift from a named site or coordinates and render the trajectory on the map.",
    parameters: {
      type: "object",
      properties: {
        site_name: { type: "string", description: "Name (or partial name) of a monitoring site" },
        latitude: { type: "number", description: "Starting latitude if no site_name is given" },
        longitude: { type: "number", description: "Starting longitude if no site_name is given" },
        mode: { type: "string", enum: ["forward", "backward"], description: "forward = where plastic goes, backward = where it came from" },
        days: { type: "number", description: "Number of days to simulate (5 to 120, default 30)" },
      },
    },
  },
  {
    name: "find_nearest_sites",
    description: "Geocode a real-world city, bay, sea, or use coordinates to find the closest microplastic monitoring sites.",
    parameters: {
      type: "object",
      properties: {
        place_name: { type: "string", description: "Real place name, e.g. Chennai, Tokyo Bay, Mediterranean" },
        latitude: { type: "number", description: "Latitude if coordinates are already known" },
        longitude: { type: "number", description: "Longitude if coordinates are already known" },
        limit: { type: "number", description: "Number of nearest sites to return (default 5)" },
      },
    },
  },
  {
    name: "get_observations",
    description: "Read citizen microplastic observation reports.",
    parameters: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["pending", "approved", "rejected"], description: "Optional status filter" },
      },
    },
  },
  {
    name: "create_observation",
    description: "Log a new citizen microplastic observation report.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string", description: "Location or beach name" },
        description: { type: "string", description: "What was observed" },
        severity: { type: "string", enum: ["Low", "Medium", "High"], description: "Severity level" },
      },
      required: ["location", "description"],
    },
  },
];

function findSiteByName(points, name) {
  if (!name) return null;
  const q = name.toLowerCase().trim();
  return (
    points.find((p) => p.name.toLowerCase() === q) ||
    points.find((p) => p.name.toLowerCase().includes(q)) ||
    points.find((p) => q.includes(p.name.toLowerCase()))
  );
}

async function executeTool(name, args = {}, points = [], state = {}) {
  switch (name) {
    case "query_pollution_sites": {
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 8));
      let matches = [...points];
      if (args.ocean) {
        const o = args.ocean.toLowerCase();
        matches = matches.filter((p) => p.ocean.toLowerCase().includes(o));
      }
      if (args.risk_level) {
        matches = matches.filter((p) => p.risk_level.toLowerCase() === args.risk_level.toLowerCase());
      }
      if (args.min_concentration !== undefined) {
        matches = matches.filter((p) => p.concentration >= Number(args.min_concentration));
      }
      if (args.query) {
        const q = args.query.toLowerCase();
        matches = matches.filter(
          (p) => p.name.toLowerCase().includes(q) || (p.source || "").toLowerCase().includes(q) || p.ocean.toLowerCase().includes(q)
        );
      }
      matches.sort((a, b) => b.concentration - a.concentration);
      const top = matches.slice(0, limit);
      if (top[0]) {
        state.mapAction = {
          type: "sites",
          sites: top,
          selected: top[0],
          flyTarget: { lat: top[0].latitude, lng: top[0].longitude, zoom: 4, ts: Date.now() },
        };
      }
      return {
        totalMatches: matches.length,
        sites: top.map((p) => ({
          id: p.id,
          name: p.name,
          ocean: p.ocean,
          latitude: p.latitude,
          longitude: p.longitude,
          concentration: p.concentration,
          risk_level: p.risk_level,
          source: p.source,
          current_speed: p.current_speed,
          current_direction: p.current_direction,
        })),
      };
    }

    case "compute_ocean_stats": {
      const subset = args.ocean
        ? points.filter((p) => p.ocean.toLowerCase().includes(args.ocean.toLowerCase()))
        : points;
      return summarize(subset);
    }

    case "run_drift_prediction": {
      let site = findSiteByName(points, args.site_name);
      if (!site && Number.isFinite(Number(args.latitude)) && Number.isFinite(Number(args.longitude))) {
        site = {
          id: "agent-point",
          name: args.site_name || `Ocean Point (${Number(args.latitude).toFixed(2)}°, ${Number(args.longitude).toFixed(2)}°)`,
          ocean: "Open Ocean",
          latitude: Number(args.latitude),
          longitude: Number(args.longitude),
          concentration: 350,
          risk_level: "Medium",
          source: "Custom coordinate",
          current_speed: 0.45,
          current_direction: 90,
        };
      }
      if (!site) site = [...points].sort((a, b) => b.concentration - a.concentration)[0];
      const mode = args.mode === "backward" ? "backward" : "forward";
      const days = Math.max(5, Math.min(120, Number(args.days) || 30));
      const prediction = predictDrift(site, mode, days);
      state.mapAction = { type: "drift", point: site, prediction };
      return {
        site: site.name,
        ocean: site.ocean,
        start: { lat: site.latitude, lng: site.longitude },
        mode: prediction.mode,
        days: prediction.days,
        totalKm: prediction.totalKm,
        heading: compass(mode === "forward" ? site.current_direction : (site.current_direction + 180) % 360),
        endpoint: {
          lat: Number(prediction.endpoint.lat.toFixed(2)),
          lng: Number((prediction.endpoint.wrappedLng ?? prediction.endpoint.lng).toFixed(2)),
        },
        confidence: prediction.confidence,
      };
    }

    case "find_nearest_sites": {
      let lat = Number(args.latitude);
      let lng = Number(args.longitude);
      let resolvedPlace = args.place_name || null;

      if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && args.place_name) {
        try {
          const places = await searchLocations(args.place_name);
          if (places[0]) {
            lat = places[0].lat;
            lng = places[0].lng;
            resolvedPlace = places[0].shortName;
          }
        } catch {
          /* fall through */
        }
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { error: "Could not resolve location coordinates. Try providing a city, bay, or lat/lng." };
      }
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 5));
      const nearest = points
        .map((p) => ({ ...p, distanceKm: Math.round(distanceKm(lat, lng, p.latitude, p.longitude)) }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, limit);

      state.mapAction = {
        type: "sites",
        sites: nearest,
        selected: nearest[0],
        flyTarget: { lat, lng, zoom: 5, ts: Date.now() },
      };
      return {
        resolvedPlace,
        coordinates: { lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) },
        nearest: nearest.map((p) => ({
          id: p.id,
          name: p.name,
          ocean: p.ocean,
          distanceKm: p.distanceKm,
          concentration: p.concentration,
          risk_level: p.risk_level,
          source: p.source,
        })),
      };
    }

    case "get_observations": {
      const list = await getObservations();
      const filtered = args.status ? list.filter((o) => o.status === args.status) : list;
      return { total: filtered.length, observations: filtered.slice(0, 10) };
    }

    case "create_observation": {
      const obs = {
        location: args.location || "Unspecified coastal location",
        description: args.description || "Plastic fragments observed.",
        severity: ["Low", "Medium", "High"].includes(args.severity) ? args.severity : "Medium",
      };
      const updated = await addObservation(obs);
      return { created: true, observation: updated[0], totalObservations: updated.length };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

const SYSTEM_PROMPT = `You are Eco-AI Ocean Agent, an expert marine microplastic scientist and geospatial analyst.
You have real tools to query the 100-site microplastic monitoring dataset, compute statistics, geocode real places worldwide, simulate forward/backward ocean drift trajectories, and inspect or log citizen observations.
Always call tools before citing numbers, coordinates, or drift distances. Keep answers concise, clear, and actionable, and note physical model limits when discussing drift predictions.`;

async function runOpenAIAgent(messages, points, apiKey, state, toolLog) {
  const apiMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
  ];
  const tools = TOOL_SPECS.map((t) => ({ type: "function", function: t }));

  for (let step = 0; step < 5; step++) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: apiMessages,
        tools,
        tool_choice: "auto",
        max_tokens: 600,
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${err.slice(0, 180)}`);
    }
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("Empty OpenAI response");

    apiMessages.push(msg);
    if (!msg.tool_calls?.length) {
      return { reply: msg.content, provider: "OpenAI (gpt-4o-mini)" };
    }

    for (const call of msg.tool_calls) {
      let args = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        args = {};
      }
      const result = await executeTool(call.function.name, args, points, state);
      toolLog.push({ tool: call.function.name, args, result });
      apiMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }
  return { reply: "Completed tool analysis.", provider: "OpenAI (gpt-4o-mini)" };
}

async function runGeminiAgent(messages, points, apiKey, state, toolLog) {
  const contents = messages.slice(-8).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const functionDeclarations = TOOL_SPECS.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));

  for (let step = 0; step < 5; step++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          tools: [{ functionDeclarations }],
        }),
      }
    );
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${err.slice(0, 180)}`);
    }
    const data = await res.json();
    const candidate = data.candidates?.[0]?.content;
    if (!candidate?.parts?.length) throw new Error("Empty Gemini response");

    contents.push(candidate);
    const fnCalls = candidate.parts.filter((p) => p.functionCall);
    if (!fnCalls.length) {
      const text = candidate.parts.map((p) => p.text || "").join("\n").trim();
      return { reply: text, provider: "Gemini (2.5 Flash)" };
    }

    const fnResponses = [];
    for (const part of fnCalls) {
      const { name, args } = part.functionCall;
      const result = await executeTool(name, args || {}, points, state);
      toolLog.push({ tool: name, args: args || {}, result });
      fnResponses.push({
        functionResponse: { name, response: { result } },
      });
    }
    contents.push({ role: "user", parts: fnResponses });
  }
  return { reply: "Completed tool analysis.", provider: "Gemini (2.5 Flash)" };
}

async function runLocalAutonomousAgent(prompt, points, state, toolLog) {
  const q = prompt.toLowerCase();

  // 1. Create observation intent
  if ((q.includes("report") || q.includes("log") || q.includes("add")) && q.includes("observation")) {
    const locMatch = prompt.match(/(?:at|near|in)\s+([^,.]+)/i);
    const location = locMatch ? locMatch[1].trim() : "Coastal report via AI Agent";
    const severity = q.includes("high") ? "High" : q.includes("low") ? "Low" : "Medium";
    const args = { location, description: prompt, severity };
    const result = await executeTool("create_observation", args, points, state);
    toolLog.push({ tool: "create_observation", args, result });
    return {
      reply: `Logged a new **${severity}** severity observation at **${location}** (status: pending review). Total observations: ${result.totalObservations}.`,
      provider: "Local Tool Agent",
    };
  }

  // 2. Observations query
  if (q.includes("observation") || q.includes("pending") || q.includes("citizen")) {
    const status = q.includes("pending") ? "pending" : q.includes("approved") ? "approved" : undefined;
    const args = status ? { status } : {};
    const result = await executeTool("get_observations", args, points, state);
    toolLog.push({ tool: "get_observations", args, result });
    const lines = result.observations
      .slice(0, 5)
      .map((o) => `- **${o.location}** (${o.severity}, ${o.status}): ${o.description}`);
    return {
      reply: `Found **${result.total}** citizen observation(s)${status ? ` with status *${status}*` : ""}:\n${lines.join("\n")}`,
      provider: "Local Tool Agent",
    };
  }

  // 3. Drift prediction intent
  if (q.includes("drift") || q.includes("predict") || q.includes("simulate") || q.includes("trace") || q.includes("backward") || q.includes("forward")) {
    const mode = q.includes("backward") || q.includes("trace") || q.includes("source") || q.includes("came from") ? "backward" : "forward";
    const daysMatch = prompt.match(/(\d+)\s*(?:day|days|d\b)/i);
    const days = daysMatch ? Number(daysMatch[1]) : 30;
    const matchedSite = points.find((p) => q.includes(p.name.toLowerCase())) || points.find((p) => p.name.toLowerCase().split(" ").some((w) => w.length > 4 && q.includes(w)));
    const args = { site_name: matchedSite?.name || "Great Pacific Garbage Patch", mode, days };
    const result = await executeTool("run_drift_prediction", args, points, state);
    toolLog.push({ tool: "run_drift_prediction", args, result });
    return {
      reply:
        `**${mode === "forward" ? "Forward" : "Backward"} Drift Simulation — ${result.site}** (${result.ocean})\n` +
        `- **Duration:** ${result.days} days\n` +
        `- **Estimated travel:** ${result.totalKm.toLocaleString()} km heading **${result.heading}**\n` +
        `- **Predicted ${mode === "forward" ? "destination" : "origin"}:** ${result.endpoint.lat}°, ${result.endpoint.lng}° (${result.confidence}% model confidence)\n\n` +
        `I've plotted the trajectory on the map. *Limit: assumes steady surface current without windage or seasonal shifts.*`,
      provider: "Local Tool Agent",
    };
  }

  // 4. Nearest sites to a real place
  const nearMatch = prompt.match(/(?:near|around|close to|closest to|by)\s+([a-zA-Z\s,]{2,40})/i);
  if (nearMatch && !["ocean", "pacific", "atlantic", "indian", "arctic"].some((o) => nearMatch[1].toLowerCase().includes(o))) {
    const place_name = nearMatch[1].replace(/[?.!]+$/, "").trim();
    const args = { place_name, limit: 5 };
    const result = await executeTool("find_nearest_sites", args, points, state);
    toolLog.push({ tool: "find_nearest_sites", args, result });
    if (!result.error) {
      const lines = result.nearest.map(
        (s) => `- **${s.name}** (${s.ocean}) — ${s.distanceKm.toLocaleString()} km away · ${s.concentration} particles/m³ (${s.risk_level})`
      );
      return {
        reply: `Nearest monitored microplastic sites to **${result.resolvedPlace || place_name}** (${result.coordinates.lat}°, ${result.coordinates.lng}°):\n${lines.join("\n")}`,
        provider: "Local Tool Agent",
      };
    }
  }

  // 5. Statistics / ocean comparison
  if (q.includes("stat") || q.includes("average") || q.includes("compare") || q.includes("highest ocean") || q.includes("which ocean") || q.includes("trend") || q.includes("summary")) {
    const oceanMatch = ["pacific", "atlantic", "indian", "arctic"].find((o) => q.includes(o));
    const args = oceanMatch ? { ocean: oceanMatch } : {};
    const stats = await executeTool("compute_ocean_stats", args, points, state);
    toolLog.push({ tool: "compute_ocean_stats", args, result: stats });
    const sortedOceans = [...stats.byOcean].sort((a, b) => b.average - a.average);
    const oceanSummary = sortedOceans.map((o) => `- **${o.ocean}:** ${o.average} particles/m³ (${o.sites} sites)`).join("\n");
    const firstMonth = stats.trend[0];
    const lastMonth = stats.trend[stats.trend.length - 1];
    return {
      reply:
        `**Ocean Microplastic Summary** (${stats.total} sites, ${stats.high} high-risk, overall avg ${stats.avg} particles/m³):\n` +
        `${oceanSummary}\n\n` +
        `Six-month trend moved from **${firstMonth?.average}** (${firstMonth?.month}) to **${lastMonth?.average}** (${lastMonth?.month}) particles/m³.`,
      provider: "Local Tool Agent",
    };
  }

  // 6. Site query / hotspot search
  const ocean = ["pacific", "atlantic", "indian", "arctic"].find((o) => q.includes(o));
  const risk_level = q.includes("high") ? "High" : q.includes("medium") ? "Medium" : q.includes("low") ? "Low" : undefined;
  const matchedName = points.find((p) => q.includes(p.name.toLowerCase()))?.name;
  const queryArgs = {
    ...(ocean ? { ocean } : {}),
    ...(risk_level ? { risk_level } : {}),
    ...(matchedName ? { query: matchedName } : {}),
    limit: 5,
  };
  const queryRes = await executeTool("query_pollution_sites", queryArgs, points, state);
  toolLog.push({ tool: "query_pollution_sites", args: queryArgs, result: queryRes });
  const lines = queryRes.sites.map(
    (s) => `- **${s.name}** (${s.ocean}) — ${s.concentration} particles/m³ · **${s.risk_level}** risk · Source: ${s.source}`
  );
  return {
    reply:
      queryRes.totalMatches > 0
        ? `Found **${queryRes.totalMatches}** matching site(s). Top results:\n${lines.join("\n")}`
        : "No sites matched those criteria. Try asking about a specific ocean (Pacific, Atlantic, Indian, Arctic) or simulate drift for a site.",
    provider: "Local Tool Agent",
  };
}

export async function runAiAgentTurn({ messages, points }) {
  const config = getAgentConfig();
  const state = { mapAction: null };
  const toolLog = [];
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content || "";

  const wantsOpenAI = (config.provider === "openai" || (config.provider === "auto" && config.apiKey?.startsWith("sk-"))) && config.apiKey;
  const wantsGemini = (config.provider === "gemini" || (config.provider === "auto" && config.apiKey && !config.apiKey.startsWith("sk-"))) && config.apiKey;

  if (wantsOpenAI) {
    try {
      const out = await runOpenAIAgent(messages, points, config.apiKey, state, toolLog);
      return { ...out, toolLog, mapAction: state.mapAction };
    } catch (err) {
      const fallback = await runLocalAutonomousAgent(lastUser, points, state, toolLog);
      return {
        ...fallback,
        reply: `${fallback.reply}\n\n*(Note: OpenAI call failed — ${err.message})*`,
        toolLog,
        mapAction: state.mapAction,
      };
    }
  }

  if (wantsGemini) {
    try {
      const out = await runGeminiAgent(messages, points, config.apiKey, state, toolLog);
      return { ...out, toolLog, mapAction: state.mapAction };
    } catch (err) {
      const fallback = await runLocalAutonomousAgent(lastUser, points, state, toolLog);
      return {
        ...fallback,
        reply: `${fallback.reply}\n\n*(Note: Gemini call failed — ${err.message})*`,
        toolLog,
        mapAction: state.mapAction,
      };
    }
  }

  if (supabase && config.provider !== "local") {
    try {
      const { data, error } = await supabase.functions.invoke("ai-agent", {
        body: { messages: messages.slice(-8) },
      });
      if (!error && data?.reply) {
        return {
          reply: data.reply,
          provider: data.provider || "Supabase AI Agent",
          toolLog: data.toolLog || [],
          mapAction: data.mapAction || null,
        };
      }
    } catch {
      /* fall through to local autonomous agent */
    }
  }

  const out = await runLocalAutonomousAgent(lastUser, points, state, toolLog);
  return { ...out, toolLog, mapAction: state.mapAction };
}
