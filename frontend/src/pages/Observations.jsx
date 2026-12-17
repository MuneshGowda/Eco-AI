import { useEffect, useRef, useState } from "react";
import { Upload, Check, X } from "lucide-react";
import { getObservations, addObservation, setObservationStatus } from "../services/storage.js";
import RiskBadge from "../components/RiskBadge.jsx";

const statusStyle = {
  pending: "bg-buoy/15 text-buoy-dark",
  approved: "bg-tide-100 text-tide-600",
  rejected: "bg-coral/10 text-coral",
};

export default function Observations() {
  const [list, setList] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [form, setForm] = useState({ location: "", description: "", severity: "Medium" });
  const [sent, setSent] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    getObservations().then(setList);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setList(await addObservation(form));
    setForm({ location: "", description: "", severity: "Medium" });
    setSent(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSent(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Observations</h1>
          <p className="text-abyss/60">Report plastic you see. An admin reviews every report before it goes live.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} className="accent-tide" />
          Admin view (demo)
        </label>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="card space-y-4 lg:col-span-1">
          <h2 className="text-lg font-bold">New observation</h2>
          <label className="block text-sm">
            <span className="mb-1 block text-abyss/60">Location</span>
            <input
              required
              className="input"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="Beach, bay or coordinates"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-abyss/60">What did you see?</span>
            <textarea
              required
              rows={4}
              className="input"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-abyss/60">Severity</span>
            <select className="input" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {["Low", "Medium", "High"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button className="btn-primary w-full">
            <Upload size={16} /> Submit observation
          </button>
          {sent && (
            <p role="status" className="text-sm text-tide-600">
              Submitted for review. An admin can approve or reject it.
            </p>
          )}
        </form>

        <div className="space-y-3 lg:col-span-2">
          {list.map((o) => (
            <article key={o.id} className="card flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold">{o.location}</h3>
                  <RiskBadge level={o.severity} />
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle[o.status]}`}>{o.status}</span>
                </div>
                <p className="mt-1 text-sm text-abyss/70">{o.description}</p>
                <p className="mt-1 text-xs text-abyss/40">{o.created_at}</p>
              </div>
              {admin && o.status === "pending" && (
                <div className="flex gap-2">
                  <button className="btn-primary" onClick={async () => setList(await setObservationStatus(o.id, "approved"))}>
                    <Check size={16} /> Approve
                  </button>
                  <button className="btn-ghost" onClick={async () => setList(await setObservationStatus(o.id, "rejected"))}>
                    <X size={16} /> Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
