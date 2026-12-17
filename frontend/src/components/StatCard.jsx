export default function StatCard({ icon: Icon, label, value, hint, tone = "tide" }) {
  const tones = {
    tide: "bg-tide-100 text-tide",
    coral: "bg-coral/10 text-coral",
    buoy: "bg-buoy/15 text-buoy-dark",
  };
  return (
    <div className="card flex items-start gap-4">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-abyss/60">{label}</p>
        <p className="font-display text-3xl font-bold leading-tight">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-abyss/50">{hint}</p>}
      </div>
    </div>
  );
}
