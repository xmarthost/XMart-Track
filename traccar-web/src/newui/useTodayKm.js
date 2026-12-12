import { useEffect, useState } from 'react';
import { XM_TIMEZONE } from '../common/util/formatter';

// start of today in Pakistan time
export const pkDayStart = (offsetDays = 0) => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: XM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const start = new Date(`${parts}T00:00:00+05:00`);
  return new Date(start.getTime() - offsetDays * 86400000);
};

const cache = { at: 0, key: '', value: {} };

// km driven today per vehicle (summary report, in batches), refreshed every 5 minutes
const useTodayKm = (deviceIds) => {
  const key = deviceIds
    .slice()
    .sort((a, b) => a - b)
    .join(',');
  const [value, setValue] = useState(cache.key === key ? cache.value : {});

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const load = async () => {
      if (cache.key === key && Date.now() - cache.at < 4 * 60 * 1000) {
        setValue(cache.value);
        return;
      }
      const ids = key.split(',');
      const from = pkDayStart().toISOString();
      const to = new Date().toISOString();
      const result = {};
      for (let i = 0; i < ids.length; i += 80) {
        const query = new URLSearchParams({ from, to });
        ids.slice(i, i + 80).forEach((id) => query.append('deviceId', id));
        try {
          const response = await fetch(`api/reports/summary?${query.toString()}`, {
            headers: { Accept: 'application/json' },
          });
          if (response.ok) {
            (await response.json()).forEach((row) => {
              result[row.deviceId] = row;
            });
          }
        } catch {
          // keep what was loaded
        }
      }
      if (!active) return;
      cache.at = Date.now();
      cache.key = key;
      cache.value = result;
      setValue(result);
    };
    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [key]);

  return value;
};

export default useTodayKm;
