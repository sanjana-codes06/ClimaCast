import { useState } from 'react';
import { Plus, Trash2, GitCompare, Loader2 } from 'lucide-react';

const DEFAULT_COMPARE_CITIES = [
  { name: 'Bengaluru, India', lat: 12.9716, lon: 77.5946 },
  { name: 'London, UK', lat: 51.5074, lon: -0.1278 },
  { name: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
];

export function ComparePanel({ modelType, horizon, days }) {
  const [cities, setCities] = useState(DEFAULT_COMPARE_CITIES);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      const json = await res.json();
      setSearchResults(json.results || []);
    } catch {
      setSearchResults([]);
    }
  }

  function addCity(r) {
    if (cities.length >= 4) return;
    const label = [r.name, r.country].filter(Boolean).join(', ');
    if (cities.some((c) => c.name === label)) return;
    setCities([...cities, { name: label, lat: r.latitude, lon: r.longitude }]);
    setSearchResults([]);
    setQuery('');
  }

  function removeCity(name) {
    setCities(cities.filter((c) => c.name !== name));
  }

  async function runComparison() {
    if (cities.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cities, modelType, horizon, days }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Comparison failed');
      setData(json.comparisons);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Multi-City Localized Forecast Comparison
            </h2>
            <p className="text-xs text-slate-400">
              Train separate ML models on each city&apos;s historical climate (up to 4 cities).
            </p>
          </div>
          <button
            onClick={runComparison}
            disabled={loading || cities.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-4 py-2 text-sm font-medium text-slate-950 transition cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
            Compare Forecasts
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {cities.map((c) => (
            <span
              key={c.name}
              className="inline-flex items-center gap-2 rounded-full bg-slate-800 border border-slate-700 px-3 py-1 text-xs text-slate-200"
            >
              {c.name}
              <button
                onClick={() => removeCity(c.name)}
                className="text-slate-400 hover:text-rose-400 cursor-pointer"
                title="Remove city"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>

        {cities.length < 4 && (
          <form onSubmit={handleSearch} className="relative flex gap-2 max-w-md">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Add city to compare (e.g. Paris, Nairobi)..."
              className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Find
            </button>
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-10 z-20 rounded-lg border border-slate-700 bg-slate-900 shadow-xl overflow-hidden">
                {searchResults.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => addCity(r)}
                    className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 border-b border-slate-800 last:border-0 cursor-pointer"
                  >
                    {r.name} {r.admin1 ? `(${r.admin1})` : ''} — {r.country}
                  </button>
                ))}
              </div>
            )}
          </form>
        )}

        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
      </div>

      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.map((item) => {
            const avgPredTemp = (
              item.forecast.reduce((s, d) => s + d.tempMean, 0) / item.forecast.length
            ).toFixed(1);
            const totalPredRain = item.forecast.reduce((s, d) => s + d.precip, 0).toFixed(1);
            return (
              <div
                key={item.location.name}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-100">{item.location.name}</h3>
                    <span className="text-[11px] text-slate-400">
                      Source: {item.dataSource} · Temp R²: {item.metrics.tempMean.r2} · RMSE:{' '}
                      {item.metrics.tempMean.rmse}°C
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    Comfort {item.comfortScore}/100
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-950/70 p-2">
                    <div className="text-[11px] text-slate-400">Forecast Avg</div>
                    <div className="text-base font-bold text-sky-300">{avgPredTemp}°C</div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 p-2">
                    <div className="text-[11px] text-slate-400">Forecast Rain</div>
                    <div className="text-base font-bold text-indigo-300">{totalPredRain} mm</div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 p-2">
                    <div className="text-[11px] text-slate-400">Hist. Avg</div>
                    <div className="text-base font-bold text-amber-300">{item.stats.avgTemp}°C</div>
                  </div>
                </div>

                <div className="space-y-1">
                  {item.forecast.slice(0, 5).map((d) => (
                    <div
                      key={d.date}
                      className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60 last:border-0"
                    >
                      <span className="text-slate-400 w-20">{d.date.slice(5)}</span>
                      <span className="text-slate-200 flex-1">{d.condition}</span>
                      <span className="text-sky-300 font-medium">
                        {d.tempMin}° / {d.tempMax}°C
                      </span>
                      <span className="text-indigo-300 w-16 text-right">{d.precip} mm</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
