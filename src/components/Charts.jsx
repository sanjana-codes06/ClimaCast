import { useState } from 'react';

/**
 * Responsive SVG Temperature Forecast Chart
 * Displays recent historical temperatures + ML predicted mean, min/max, and 95% confidence band.
 */
export function TemperatureForecastChart({ history = [], forecast = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const histSlice = history.slice(-14).map((d) => ({
    date: d.date,
    tempMean: d.tempMean,
    tempMin: d.tempMin,
    tempMax: d.tempMax,
    isForecast: false,
  }));

  const foreSlice = forecast.map((d) => ({
    date: d.date,
    tempMean: d.tempMean,
    tempMin: d.tempMin,
    tempMax: d.tempMax,
    tempUpper: d.tempUpper,
    tempLower: d.tempLower,
    isForecast: true,
  }));

  const points = [...histSlice, ...foreSlice];
  if (points.length === 0) return null;

  const width = 760;
  const height = 260;
  const pad = { top: 20, right: 20, bottom: 34, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = points.flatMap((p) =>
    [p.tempMean, p.tempMin, p.tempMax, p.tempUpper, p.tempLower].filter(Number.isFinite)
  );
  const minVal = Math.floor(Math.min(...allVals) - 2);
  const maxVal = Math.ceil(Math.max(...allVals) + 2);
  const range = maxVal - minVal || 1;

  const xAt = (i) => pad.left + (i / Math.max(1, points.length - 1)) * plotW;
  const yAt = (v) => pad.top + ((maxVal - v) / range) * plotH;

  const splitIndex = histSlice.length;
  const histPath = histSlice
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.tempMean).toFixed(1)}`)
    .join(' ');

  const foreStartIdx = Math.max(0, splitIndex - 1);
  const forePathPoints =
    splitIndex > 0 ? [points[splitIndex - 1], ...foreSlice] : foreSlice;
  const forePath = forePathPoints
    .map((p, idx) => {
      const i = splitIndex > 0 ? foreStartIdx + idx : idx;
      return `${idx === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.tempMean).toFixed(1)}`;
    })
    .join(' ');

  // Confidence band polygon
  const bandPtsUpper = foreSlice.map(
    (p, idx) => `${xAt(splitIndex + idx).toFixed(1)},${yAt(p.tempUpper).toFixed(1)}`
  );
  const bandPtsLower = [...foreSlice]
    .reverse()
    .map(
      (p, rIdx) =>
        `${xAt(splitIndex + foreSlice.length - 1 - rIdx).toFixed(1)},${yAt(p.tempLower).toFixed(1)}`
    );
  const bandPolygon =
    foreSlice.length > 0 ? [...bandPtsUpper, ...bandPtsLower].join(' ') : '';

  const yTicks = 5;
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {/* Horizontal grid */}
        {Array.from({ length: yTicks + 1 }, (_, t) => {
          const val = minVal + (range * t) / yTicks;
          const y = yAt(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="3 3"
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
                {val.toFixed(0)}°
              </text>
            </g>
          );
        })}

        {/* Forecast divider */}
        {splitIndex > 0 && splitIndex < points.length && (
          <g>
            <line
              x1={xAt(splitIndex - 0.5)}
              x2={xAt(splitIndex - 0.5)}
              y1={pad.top}
              y2={height - pad.bottom}
              stroke="#38bdf8"
              strokeOpacity="0.4"
              strokeDasharray="4 4"
            />
            <text
              x={xAt(splitIndex - 0.5) + 6}
              y={pad.top + 12}
              className="fill-sky-400 text-[10px] font-medium"
            >
              ML Forecast →
            </text>
          </g>
        )}

        {/* Confidence band */}
        {bandPolygon && (
          <polygon points={bandPolygon} fill="#38bdf8" fillOpacity="0.16" />
        )}

        {/* Historical line */}
        {histPath && (
          <path d={histPath} fill="none" stroke="#94a3b8" strokeWidth="2.2" />
        )}

        {/* Forecast line */}
        {forePath && (
          <path
            d={forePath}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}

        {/* Interactive points */}
        {points.map((p, i) => {
          const cx = xAt(i);
          const cy = yAt(p.tempMean);
          const showLabel = i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 7) === 0;
          return (
            <g key={p.date + i}>
              {showLabel && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px]"
                >
                  {p.date.slice(5)}
                </text>
              )}
              <circle
                cx={cx}
                cy={cy}
                r={hoverIdx === i ? 5.5 : p.isForecast ? 3.5 : 2.5}
                fill={p.isForecast ? '#38bdf8' : '#cbd5e1'}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <rect
                x={cx - plotW / points.length / 2}
                y={pad.top}
                width={plotW / points.length}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center gap-4 rounded-lg bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-slate-200">
          <span className="font-semibold text-sky-400">
            {hovered.date} ({hovered.isForecast ? 'ML Forecast' : 'Historical'})
          </span>
          <span>Mean: <strong>{hovered.tempMean}°C</strong></span>
          <span>High / Low: <strong>{hovered.tempMax}° / {hovered.tempMin}°C</strong></span>
          {hovered.isForecast && (
            <span className="text-slate-400">
              95% CI: [{hovered.tempLower}°C, {hovered.tempUpper}°C]
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Actual vs Predicted Backtest Chart
 */
export function BacktestChart({ data = [] }) {
  if (!data.length) return null;
  const width = 760;
  const height = 220;
  const pad = { top: 18, right: 18, bottom: 30, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = data.flatMap((d) => [d.actual, d.predicted]);
  const minVal = Math.floor(Math.min(...allVals) - 2);
  const maxVal = Math.ceil(Math.max(...allVals) + 2);
  const range = maxVal - minVal || 1;

  const xAt = (i) => pad.left + (i / Math.max(1, data.length - 1)) * plotW;
  const yAt = (v) => pad.top + ((maxVal - v) / range) * plotH;

  const actualPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.actual).toFixed(1)}`)
    .join(' ');
  const predPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.predicted).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
        const val = minVal + range * t;
        const y = yAt(val);
        return (
          <g key={idx}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
            <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
              {val.toFixed(0)}°
            </text>
          </g>
        );
      })}
      <path d={actualPath} fill="none" stroke="#94a3b8" strokeWidth="2" />
      <path d={predPath} fill="none" stroke="#10b981" strokeWidth="2.4" strokeDasharray="5 3" />
      {data.map((d, i) =>
        i % Math.ceil(data.length / 6) === 0 || i === data.length - 1 ? (
          <text
            key={d.date}
            x={xAt(i)}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-400 text-[10px]"
          >
            {d.date.slice(5)}
          </text>
        ) : null
      )}
    </svg>
  );
}

/**
 * Monthly Historical Precip & Avg Temp Chart
 */
export function MonthlyTrendChart({ monthly = [] }) {
  if (!monthly.length) return null;
  const width = 760;
  const height = 220;
  const pad = { top: 20, right: 42, bottom: 32, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxPrecip = Math.max(10, ...monthly.map((m) => m.totalPrecip));
  const minT = Math.floor(Math.min(...monthly.map((m) => m.avgTemp)) - 2);
  const maxT = Math.ceil(Math.max(...monthly.map((m) => m.avgTemp)) + 2);
  const tRange = maxT - minT || 1;

  const barW = Math.max(12, plotW / monthly.length - 10);
  const xCenter = (i) => pad.left + ((i + 0.5) / monthly.length) * plotW;
  const yPrecip = (p) => pad.top + plotH - (p / maxPrecip) * plotH;
  const yTemp = (t) => pad.top + ((maxT - t) / tRange) * plotH;

  const tempPath = monthly
    .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xCenter(i).toFixed(1)} ${yTemp(m.avgTemp).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.5, 1].map((t, idx) => {
        const y = pad.top + plotH * (1 - t);
        return (
          <g key={idx}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" className="fill-sky-400 text-[10px]">
              {(maxPrecip * t).toFixed(0)}mm
            </text>
            <text x={width - pad.right + 6} y={y + 4} textAnchor="start" className="fill-amber-400 text-[10px]">
              {(minT + tRange * t).toFixed(0)}°C
            </text>
          </g>
        );
      })}
      {monthly.map((m, i) => {
        const x = xCenter(i) - barW / 2;
        const y = yPrecip(m.totalPrecip);
        return (
          <g key={m.month}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(2, pad.top + plotH - y)}
              rx="3"
              fill="#0284c7"
              fillOpacity="0.65"
            />
            <text
              x={xCenter(i)}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {m.month.slice(2)}
            </text>
          </g>
        );
      })}
      <path d={tempPath} fill="none" stroke="#f59e0b" strokeWidth="2.5" />
      {monthly.map((m, i) => (
        <circle
          key={m.month + 'pt'}
          cx={xCenter(i)}
          cy={yTemp(m.avgTemp)}
          r="3.2"
          fill="#fbbf24"
        />
      ))}
    </svg>
  );
}
