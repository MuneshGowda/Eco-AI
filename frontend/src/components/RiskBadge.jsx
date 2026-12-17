const styles = {
  High: "bg-coral/10 text-coral",
  Medium: "bg-buoy/15 text-buoy-dark",
  Low: "bg-tide-100 text-tide-600",
};

export default function RiskBadge({ level }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[level] ?? styles.Low}`}>
      {level}
    </span>
  );
}
