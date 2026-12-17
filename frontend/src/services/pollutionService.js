import dataset from "@data/microplastic_dataset.json";
import { supabase } from "./supabase.js";

export async function fetchPollutionPoints() {
  if (supabase) {
    const { data, error } = await supabase.from("pollution_points").select("*");
    if (!error && data?.length) return data;
  }
  return dataset;
}

export function summarize(points) {
  const total = points.length;
  const high = points.filter((p) => p.risk_level === "High").length;
  const avg = total ? Math.round(points.reduce((s, p) => s + p.concentration, 0) / total) : 0;
  const oceans = {};
  points.forEach((p) => {
    oceans[p.ocean] = oceans[p.ocean] || { ocean: p.ocean, sum: 0, count: 0 };
    oceans[p.ocean].sum += p.concentration;
    oceans[p.ocean].count += 1;
  });
  const byOcean = Object.values(oceans).map((o) => ({
    ocean: o.ocean,
    average: Math.round(o.sum / o.count),
    sites: o.count,
  }));
  const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const trend = months.map((m, i) => ({
    month: m,
    average: Math.round(points.reduce((s, p) => s + (p.trend?.[i] ?? p.concentration), 0) / (total || 1)),
  }));
  return { total, high, avg, byOcean, trend };
}

export const RISK_COLORS = { High: "#E5584F", Medium: "#F2994A", Low: "#0E7C86" };
