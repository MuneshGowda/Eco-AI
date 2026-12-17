// Observations: Supabase when configured, otherwise browser storage.
import { supabase } from "./supabase.js";

const OBS_KEY = "ecoai_observations";

const seed = [
  { id: "s1", location: "Marina Beach, Chennai", description: "Dense fragments along the tide line after the storm.", severity: "High", status: "pending", created_at: "2026-12-10" },
  { id: "s2", location: "Juhu Beach, Mumbai", description: "Nurdles (plastic pellets) near the drain outlet.", severity: "Medium", status: "approved", created_at: "2026-12-06" },
];

function readLocalObservations() {
  try {
    const raw = localStorage.getItem(OBS_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seed;
  } catch {
    return seed;
  }
}

export async function getObservations() {
  if (supabase) {
    try {
      const { data, error } = await supabase.from("observations").select("*").order("created_at", { ascending: false });
      if (!error && data) return data;
    } catch {
      /* fall through to local storage */
    }
  }
  return readLocalObservations();
}

export async function addObservation(obs) {
  if (supabase) {
    try {
      const { error } = await supabase.from("observations").insert({ ...obs, status: "pending" });
      if (!error) return getObservations();
    } catch {
      /* fall through to local storage */
    }
  }
  const list = readLocalObservations();
  const next = [{ ...obs, id: crypto.randomUUID(), status: "pending", created_at: new Date().toISOString().slice(0, 10) }, ...list];
  localStorage.setItem(OBS_KEY, JSON.stringify(next));
  return next;
}

export async function setObservationStatus(id, status) {
  if (supabase) {
    try {
      const { error } = await supabase.from("observations").update({ status }).eq("id", id);
      if (!error) return getObservations();
    } catch {
      /* fall through to local storage */
    }
  }
  const list = readLocalObservations().map((o) => (o.id === id ? { ...o, status } : o));
  localStorage.setItem(OBS_KEY, JSON.stringify(list));
  return list;
}
