import { useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Sun,
  Cloud,
  Wind,
  Droplets,
  Thermometer,
  Search,
  Upload,
  Download,
  BrainCircuit,
  BarChart3,
  History,
  GitCompare,
  MapPin,
  Loader2,
  AlertCircle,
  Snowflake,
  CloudLightning,
} from 'lucide-react';
import {
  TemperatureForecastChart,
  BacktestChart,
  MonthlyTrendChart,
} from './components/Charts.jsx';
import { AdvisoryCards } from './components/AdvisoryCards.jsx';
import { ComparePanel } from './components/ComparePanel.jsx';

const PRESET_CITIES = [
  { name: 'Bengaluru, India', lat: 12.9716, lon: 77.5946 },
  { name: 'New Delhi, India', lat: 28.6139, lon: 77.209 },
  { name: 'London, UK', lat: 51.5074, lon: -0.1278 },
  { name: 'New York, USA', lat: 40.7128, lon: -74.006 },
  { name: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
];

const MODEL_OPTIONS = [
  { id: 'ridge', label: 'Ridge Regression (L2)' },
  { id: 'random_forest', label: 'Random Forest Ensemble' },
  { id: 'knn', label: 'KNN Analogues' },
];

function ConditionIcon({ condition, className = 'w-5 h-5' }) {
  if (condition === 'Stormy') return <CloudLightning className={`${className} text-amber-400`} />;
  if (condition === 'Heavy Rain' || condition === 'Light Rain')
    return <CloudRain className={`${className} text-sky-400`} />;
  if (condition === 'Snow / Sleet' || condition === 'Frost / Freezing')
    return <Snowflake className={`${className} text-cyan-300`} />;
  if (condition === 'Cloudy' || condition === 'Partly Cloudy')
    return <Cloud className={`${className} text-slate-300`} />;
  return <Sun className={`${className} text-amber-300`} />;
}

export default function App() {
  const [location, setLocation] = useState(PRESET_CITIES[0]);
  const [modelType, setModelType] = useState('ridge');
  const [horizon, setHorizon] = useState(7);
  const [days, setDays] = useState(365);
  const [activeTab, setActiveTab] = useState('forecast');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const fileInputRef = useRef(null);

  async function fetchForecast(loc = location, m = modelType, h = horizon, d = days) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: loc.lat,
          lon: loc.lon,
          name: loc.name,
          modelType: m,
          horizon: h,
          days: d,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate forecast');
      setResult(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchForecast(location, modelType, horizon, days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, modelType, horizon, days]);

  async function handleSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery)}`);
      const json = await res.json();
      setSearchResults(json.results || []);
    } catch {
      setSearchResults([]);
    }
  }

  function selectSearchResult(r) {
    const label = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
    setLocation({ name: label, lat: r.latitude, lon: r.longitude });
    setSearchResults([]);
    setSearchQuery('');
  }

  async function handleCsvUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('modelType', modelType);
      form.append('horizon', String(horizon));
      const res = await fetch('/api/upload-csv', { method: 'POST', body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'CSV upload failed');
      setResult(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  const nextDay = result?.forecast?.[0];
  const avgForecastTemp = result?.forecast?.length
    ? (result.forecast.reduce((s, d) => s + d.tempMean, 0) / result.forecast.length).toFixed(1)
    : '--';
  const totalForecastRain = result?.forecast?.length
    ? result.forecast.reduce((s, d) => s + d.precip, 0).toFixed(1)
    : '--';

  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060b16]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <BrainCircuit className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">ClimaCast</h1>
              <p className="text-xs text-slate-400">
                Localized ML Weather Forecasting & Decision Support
              </p>
            </div>
          </div>

          {/* Search & CSV Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleSearch} className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any city..."
                className="w-52 sm:w-64 rounded-lg bg-slate-900 border border-slate-700 pl-9 pr-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-40 rounded-lg border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
                  {searchResults.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => selectSearchResult(r)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 border-b border-slate-800 last:border-0 cursor-pointer"
                    >
                      <span className="font-medium text-white">{r.name}</span>{' '}
                      <span className="text-slate-400">
                        {[r.admin1, r.country].filter(Boolean).join(', ')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition cursor-pointer"
              title="Upload custom historical weather CSV"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              Upload CSV
            </button>
            <a
              href="/api/sample-csv"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 px-3 py-1.5 text-xs text-slate-300 transition"
              title="Download sample CSV format"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              Sample CSV
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Controls Bar */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white mr-2">
              <MapPin className="w-4 h-4 text-sky-400" />
              {result?.location?.name || location.name}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_CITIES.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setLocation(c)}
                  className={`px-2.5 py-1 rounded-full text-xs transition cursor-pointer ${
                    location.name === c.name
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-slate-700/60'
                  }`}
                >
                  {c.name.split(',')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 text-slate-400">
              ML Model
              <select
                value={modelType}
                onChange={(e) => setModelType(e.target.value)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-sky-500"
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-slate-400">
              Horizon
              <select
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value={7}>7 Days</option>
                <option value={14}>14 Days</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-slate-400">
              History
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value={180}>180 Days</option>
                <option value={365}>365 Days</option>
                <option value={730}>2 Years</option>
              </select>
            </label>
          </div>
        </section>

        {/* Status / Warning Banner */}
        {result?.warning && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{result.warning}</span>
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <nav className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {[
            { id: 'forecast', label: 'Forecast & Advisories', icon: Sun },
            { id: 'model', label: 'ML Model & Accuracy', icon: BarChart3 },
            { id: 'history', label: 'Historical Trends & Anomalies', icon: History },
            { id: 'compare', label: 'Multi-City Comparison', icon: GitCompare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {loading && activeTab !== 'compare' ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
            <p className="text-sm">Fetching historical weather data & training ML models...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: FORECAST & ADVISORIES */}
            {activeTab === 'forecast' && result && (
              <div className="space-y-6">
                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Tomorrow&apos;s Prediction</span>
                      <Thermometer className="w-4 h-4 text-sky-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                      {nextDay?.tempMean ?? '--'}°C
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {nextDay?.condition} · {nextDay?.tempMin}° / {nextDay?.tempMax}°C
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>{horizon}-Day Avg Temp</span>
                      <Sun className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{avgForecastTemp}°C</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Hist. Baseline: {result.historical.stats.avgTemp}°C
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Cumulative Rainfall</span>
                      <Droplets className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{totalForecastRain} mm</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Next {horizon} days predicted total
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Model Accuracy (Temp)</span>
                      <BrainCircuit className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="text-2xl font-bold text-emerald-300">
                      R² {result.metrics.tempMean.r2}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      MAE: {result.metrics.tempMean.mae}°C · RMSE: {result.metrics.tempMean.rmse}°C
                    </div>
                  </div>
                </div>

                {/* Temperature Forecast Chart */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-semibold text-white">
                        Localized Temperature Trajectory & 95% Confidence Band
                      </h2>
                      <p className="text-xs text-slate-400">
                        Last 14 days observed ({result.dataSource}) + {horizon}-day recursive ML prediction
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-slate-400 inline-block" /> Observed
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-sky-400 inline-block" /> ML Forecast
                      </span>
                    </div>
                  </div>
                  <TemperatureForecastChart
                    history={result.historical.recentHistory}
                    forecast={result.forecast}
                  />
                </div>

                {/* Daily Forecast Strip */}
                <div>
                  <h2 className="font-semibold text-white mb-3">
                    {horizon}-Day Localized Weather Outlook
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    {result.forecast.map((d) => (
                      <div
                        key={d.date}
                        className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-300">
                            {d.date.slice(5)}
                          </span>
                          <ConditionIcon condition={d.condition} className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-lg font-bold text-white">{d.tempMean}°C</div>
                          <div className="text-[11px] text-slate-400">
                            {d.tempMin}° / {d.tempMax}°
                          </div>
                        </div>
                        <div className="text-[11px] text-sky-300 font-medium">{d.condition}</div>
                        <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400">
                          <div className="flex justify-between">
                            <span>Rain</span>
                            <span className="text-slate-200">{d.precip} mm</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Humidity</span>
                            <span className="text-slate-200">{d.humidity}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Wind</span>
                            <span className="text-slate-200">{d.windMax} km/h</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Domain-Specific Decision Advisories */}
                <div>
                  <h2 className="font-semibold text-white mb-3">
                    Decision-Support Advisories
                  </h2>
                  <AdvisoryCards advisories={result.advisories} />
                </div>
              </div>
            )}

            {/* TAB 2: ML MODEL & BACKTEST */}
            {activeTab === 'model' && result && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Backtest Chart */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                    <h2 className="font-semibold text-white mb-1">
                      Chronological Holdout Backtest (Last 30 Test Days)
                    </h2>
                    <p className="text-xs text-slate-400 mb-4">
                      Trained on first 80% of {result.historical.recordCount} days; evaluated on final 20%
                    </p>
                    <BacktestChart data={result.backtestSample} />
                    <div className="mt-3 flex gap-4 text-xs text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-slate-400 inline-block" /> Actual Temp
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Predicted Temp
                      </span>
                    </div>
                  </div>

                  {/* Feature Importance */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                    <h2 className="font-semibold text-white mb-1">
                      Top Predictive Features (Mean Temp)
                    </h2>
                    <p className="text-xs text-slate-400 mb-4">
                      Normalized contribution of engineered seasonal, lag, and rolling features
                    </p>
                    <div className="space-y-3">
                      {result.featureImportance.map((f) => (
                        <div key={f.feature} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono text-slate-200">{f.feature}</span>
                            <span className="text-sky-300 font-medium">
                              {(f.importance * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-500 to-indigo-400"
                              style={{ width: `${Math.min(100, f.importance * 220)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Model Comparison & All-Target Metrics */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                    <h2 className="font-semibold text-white mb-3">
                      Algorithm Benchmark (Mean Temperature)
                    </h2>
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2">Model</th>
                          <th className="py-2">MAE (°C)</th>
                          <th className="py-2">RMSE (°C)</th>
                          <th className="py-2">R² Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-slate-200">
                        {result.modelComparison.map((m) => (
                          <tr
                            key={m.model}
                            className={m.model === result.modelType ? 'bg-sky-500/10' : ''}
                          >
                            <td className="py-2.5 font-medium">
                              {m.label}{' '}
                              {m.model === result.modelType && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                                  Active
                                </span>
                              )}
                            </td>
                            <td className="py-2.5">{m.mae}</td>
                            <td className="py-2.5">{m.rmse}</td>
                            <td className="py-2.5 font-semibold text-emerald-300">{m.r2}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                    <h2 className="font-semibold text-white mb-3">
                      Validation Metrics Across All Weather Variables
                    </h2>
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2">Variable</th>
                          <th className="py-2">MAE</th>
                          <th className="py-2">RMSE</th>
                          <th className="py-2">R²</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-slate-200">
                        {Object.entries(result.metrics).map(([key, m]) => (
                          <tr key={key}>
                            <td className="py-2 font-mono text-xs text-sky-300">{key}</td>
                            <td className="py-2">{m.mae}</td>
                            <td className="py-2">{m.rmse}</td>
                            <td className="py-2">{m.r2}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: HISTORICAL TRENDS & ANOMALIES */}
            {activeTab === 'history' && result && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { label: 'Records Analyzed', value: `${result.historical.recordCount} days` },
                    { label: 'Mean Temp', value: `${result.historical.stats.avgTemp}°C` },
                    {
                      label: 'Min / Max',
                      value: `${result.historical.stats.minTemp}° / ${result.historical.stats.maxTemp}°`,
                    },
                    { label: 'Total Precip', value: `${result.historical.stats.totalPrecip} mm` },
                    { label: 'Avg Wind', value: `${result.historical.stats.avgWind} km/h` },
                    {
                      label: 'Temp Trend',
                      value: `${result.historical.stats.tempTrendPerYear > 0 ? '+' : ''}${
                        result.historical.stats.tempTrendPerYear
                      }°C/yr`,
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                    >
                      <div className="text-[11px] text-slate-400">{s.label}</div>
                      <div className="text-base font-bold text-white mt-1">{s.value}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-semibold text-white">
                        Monthly Temperature & Precipitation History
                      </h2>
                      <p className="text-xs text-slate-400">
                        {result.historical.startDate} to {result.historical.endDate}
                      </p>
                    </div>
                    <div className="flex gap-4 text-xs text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-2 bg-sky-600 inline-block rounded-xs" /> Rainfall (mm)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-amber-400 inline-block" /> Avg Temp (°C)
                      </span>
                    </div>
                  </div>
                  <MonthlyTrendChart monthly={result.historical.monthlySummary} />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                  <h2 className="font-semibold text-white mb-3">
                    Detected Historical Weather Anomalies (|z| &gt; 2.2)
                  </h2>
                  {result.historical.anomalies.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No extreme statistical anomalies detected in the selected historical window.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {result.historical.anomalies.map((a, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-slate-300">{a.date}</span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full ${
                                a.severity === 'High'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {a.severity}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-white">{a.type}</div>
                          <div className="text-xs text-slate-400">
                            Observed: <strong className="text-sky-300">{a.value}</strong> (z ={' '}
                            {a.zScore})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: MULTI-CITY COMPARISON */}
            {activeTab === 'compare' && (
              <ComparePanel modelType={modelType} horizon={horizon} days={days} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
