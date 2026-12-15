import { useEffect, useState } from 'react';

/** Segundos restantes hasta `endsAt` (timestamp ms). Devuelve 0 si es null o ya pasó. */
export const useCountdown = (endsAt: number | null): number => {
  const compute = () => (endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0);
  const [remaining, setRemaining] = useState(compute);

  useEffect(() => {
    setRemaining(compute());
    if (!endsAt) return undefined;
    const timer = setInterval(() => setRemaining(compute()), 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  return remaining;
};
