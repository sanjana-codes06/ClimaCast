/**
 * Weather Data Service
 * - Open-Meteo Geocoding & Historical Archive + Recent Days API (no API key required)
 * - Flexible CSV parser for custom localized weather datasets
 * - Deterministic latitude-aware fallback dataset if offline
 */

const FALLBACK_CITIES = [
  { name: 'Bengaluru', country: 'India', admin1: 'Karnataka', latitude: 12.9716, longitude: 77.5946 },
  { name: 'New Delhi', country: 'India', admin1: 'Delhi', latitude: 28.6139, longitude: 77.209 },
  { name: 'Mumbai', country: 'India', admin1: 'Maharashtra', latitude: 19.076, longitude: 72.8777 },
  { name: 'London', country: 'United Kingdom', admin1: 'England', latitude: 51.5074, longitude: -0.1278 },
  { name: 'New York', country: 'United States', admin1: 'New York', latitude: 40.7128, longitude: -74.006 },
  { name: 'Tokyo', country: 'Japan', admin1: 'Tokyo', latitude: 35.6762, longitude: 139.6503 },
  { name: 'Sydney', country: 'Australia', admin1: 'New South Wales', latitude: -33.8688, longitude: 151.2093 },
  { name: 'Nairobi', country: 'Kenya', admin1: 'Nairobi Area', latitude: -1.2921, longitude: 36.8219 },
];

export async function geocodeLocation(query) {
  const q = (query || '').trim();
  if (!q) return FALLBACK_CITIES.slice(0, 5);

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      q
    )}&count=6&language=en&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
    const data = await res.json();
    if (!data.results || data.results.length === 0) {
      return FALLBACK_CITIES.filter((c) =>
        c.name.toLowerCase().includes(q.toLowerCase())
      );
    }
    return data.results.map((r) => ({
      name: r.name,
      country: r.country || '',
      admin1: r.admin1 || '',
      latitude: r.latitude,
      longitude: r.longitude,
    }));
  } catch {
    return FALLBACK_CITIES.filter((c) =>
      c.name.toLowerCase().includes(q.toLowerCase())
    );
  }
}

function formatDate(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Generates realistic synthetic historical weather data parameterized by latitude
 * for offline fallback or testing.
 */
export function generateSyntheticHistory(lat = 20, days = 365) {
  const series = [];
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);

  const absLat = Math.abs(lat);
  const baseTemp = Math.max(4, 30 - absLat * 0.42);
  const seasonalAmp = Math.min(14, 2 + absLat * 0.25);
  const hemisphereSign = lat >= 0 ? 1 : -1;

  let seed = Math.round(Math.abs(lat * 1000)) + 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let prevNoise = 0;
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    const doy = Math.floor((d - new Date(Date.UTC(d.getUTCFullYear(), 0, 0))) / 86400000);
    const seasonal =
      hemisphereSign * seasonalAmp * Math.sin(((2 * Math.PI) / 365.25) * (doy - 105));

    prevNoise = 0.65 * prevNoise + (rand() - 0.5) * 3.2;
    const tempMean = baseTemp + seasonal + prevNoise;
    const diurnal = 5 + rand() * 4.5;
    const tempMax = tempMean + diurnal * 0.55;
    const tempMin = tempMean - diurnal * 0.45;

    const rainRoll = rand();
    const precip = rainRoll > 0.72 ? +(Math.pow(rand(), 2) * 28).toFixed(1) : 0;
    const humidity = Math.max(
      20,
      Math.min(98, +(55 + (precip > 0 ? 22 : 0) - prevNoise * 1.8 + (rand() - 0.5) * 16).toFixed(0))
    );
    const windMax = +(8 + rand() * 18 + (precip > 8 ? 14 : 0)).toFixed(1);

    series.push({
      date: formatDate(d),
      tempMax: +tempMax.toFixed(1),
      tempMin: +tempMin.toFixed(1),
      tempMean: +tempMean.toFixed(1),
      precip,
      humidity,
      windMax,
    });
  }
  return series;
}

export async function fetchHistoricalWeather(lat, lon, days = 365) {
  const clampedDays = Math.max(60, Math.min(730, Number(days) || 365));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const archiveEnd = new Date(today);
  archiveEnd.setUTCDate(archiveEnd.getUTCDate() - 3);
  const archiveStart = new Date(today);
  archiveStart.setUTCDate(archiveStart.getUTCDate() - clampedDays);

  const dailyVars =
    'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean,wind_speed_10m_max';

  try {
    const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${formatDate(
      archiveStart
    )}&end_date=${formatDate(archiveEnd)}&daily=${dailyVars}&timezone=auto`;

    const recentUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&past_days=5&forecast_days=1&daily=${dailyVars}&timezone=auto`;

    const [archRes, recRes] = await Promise.all([
      fetch(archiveUrl, { signal: AbortSignal.timeout(12000) }),
      fetch(recentUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null),
    ]);

    if (!archRes.ok) throw new Error(`Open-Meteo Archive HTTP ${archRes.status}`);
    const archJson = await archRes.json();

    const byDate = new Map();
    const ingestDaily = (daily) => {
      if (!daily || !Array.isArray(daily.time)) return;
      for (let i = 0; i < daily.time.length; i++) {
        const tMax = daily.temperature_2m_max?.[i];
        const tMin = daily.temperature_2m_min?.[i];
        const tMean =
          daily.temperature_2m_mean?.[i] ??
          (Number.isFinite(tMax) && Number.isFinite(tMin) ? (tMax + tMin) / 2 : null);

        if (!Number.isFinite(tMean)) continue;
        byDate.set(daily.time[i], {
          date: daily.time[i],
          tempMax: +(Number.isFinite(tMax) ? tMax : tMean + 3).toFixed(1),
          tempMin: +(Number.isFinite(tMin) ? tMin : tMean - 3).toFixed(1),
          tempMean: +tMean.toFixed(1),
          precip: +(daily.precipitation_sum?.[i] ?? 0).toFixed(1),
          humidity: +(daily.relative_humidity_2m_mean?.[i] ?? 65).toFixed(0),
          windMax: +(daily.wind_speed_10m_max?.[i] ?? 12).toFixed(1),
        });
      }
    };

    ingestDaily(archJson.daily);
    if (recRes && recRes.ok) {
      const recJson = await recRes.json();
      ingestDaily(recJson.daily);
    }

    const series = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (series.length < 45) throw new Error('Insufficient records from Open-Meteo');

    return { source: 'open-meteo', series };
  } catch (err) {
    return {
      source: 'synthetic-fallback',
      warning: `Live API unavailable (${err.message}); using latitude-calibrated synthetic history.`,
      series: generateSyntheticHistory(lat, clampedDays),
    };
  }
}

/**
 * Parses a CSV string containing daily historical weather records.
 */
export function parseWeatherCsv(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 46) {
    throw new Error('CSV must include a header row and at least 45 daily records.');
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));
  const findCol = (aliases) => headers.findIndex((h) => aliases.includes(h));

  const idxDate = findCol(['date', 'time', 'timestamp', 'day']);
  const idxMax = findCol(['temp_max', 'tempmax', 'tmax', 'temperature_2m_max', 'max_temp']);
  const idxMin = findCol(['temp_min', 'tempmin', 'tmin', 'temperature_2m_min', 'min_temp']);
  const idxMean = findCol(['temp_mean', 'tempmean', 'temp', 'tavg', 'temperature', 'temperature_2m_mean']);
  const idxPrecip = findCol(['precip', 'precipitation', 'precipitation_sum', 'rain', 'rainfall']);
  const idxHumidity = findCol(['humidity', 'rh', 'relative_humidity', 'relative_humidity_2m_mean']);
  const idxWind = findCol(['wind', 'wind_max', 'windmax', 'wind_speed', 'wind_speed_10m_max']);

  if (idxDate === -1 || (idxMean === -1 && (idxMax === -1 || idxMin === -1))) {
    throw new Error(
      'CSV must contain a "date" column and either "temp_mean" (or "temp") or both "temp_max" and "temp_min".'
    );
  }

  const series = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/['"]/g, ''));
    const rawDate = cols[idxDate];
    if (!rawDate || !/^\d{4}-\d{2}-\d{2}/.test(rawDate)) continue;

    const tMax = idxMax !== -1 ? parseFloat(cols[idxMax]) : NaN;
    const tMin = idxMin !== -1 ? parseFloat(cols[idxMin]) : NaN;
    const tMeanRaw = idxMean !== -1 ? parseFloat(cols[idxMean]) : NaN;

    const tempMean = Number.isFinite(tMeanRaw)
      ? tMeanRaw
      : Number.isFinite(tMax) && Number.isFinite(tMin)
      ? (tMax + tMin) / 2
      : NaN;

    if (!Number.isFinite(tempMean)) continue;

    const tempMax = Number.isFinite(tMax) ? tMax : tempMean + 3.5;
    const tempMin = Number.isFinite(tMin) ? tMin : tempMean - 3.5;
    const precip = idxPrecip !== -1 && Number.isFinite(parseFloat(cols[idxPrecip])) ? Math.max(0, parseFloat(cols[idxPrecip])) : 0;
    const humidity =
      idxHumidity !== -1 && Number.isFinite(parseFloat(cols[idxHumidity]))
        ? Math.max(5, Math.min(100, parseFloat(cols[idxHumidity])))
        : 65;
    const windMax =
      idxWind !== -1 && Number.isFinite(parseFloat(cols[idxWind]))
        ? Math.max(0, parseFloat(cols[idxWind]))
        : 12;

    series.push({
      date: rawDate.slice(0, 10),
      tempMax: +tempMax.toFixed(1),
      tempMin: +tempMin.toFixed(1),
      tempMean: +tempMean.toFixed(1),
      precip: +precip.toFixed(1),
      humidity: +humidity.toFixed(0),
      windMax: +windMax.toFixed(1),
    });
  }

  if (series.length < 45) {
    throw new Error(`Only ${series.length} valid rows parsed; at least 45 daily records are required.`);
  }

  return series.sort((a, b) => a.date.localeCompare(b.date));
}
