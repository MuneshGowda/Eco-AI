import { useEffect, useState } from "react";
import { fetchPollutionPoints } from "../services/pollutionService.js";

export default function usePollution() {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchPollutionPoints().then((d) => {
      if (alive) {
        setPoints(d);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  return { points, loading };
}
