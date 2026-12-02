import express from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  geocodeLocation,
  fetchHistoricalWeather,
  parseWeatherCsv,
  generateSyntheticHistory,
} from './services/weatherApi.js';
import { runWeatherForecast } from './ml/forecaster.js';
import { generateAdvisories } from './services/advisories.js';

const app = express();
const PORT = process.env.PORT || 3001;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ClimaCast ML API' });
});

app.get('/api/geocode', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const results = await geocodeLocation(q);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/forecast', async (req, res) => {
  try {
    const {
      lat = 12.9716,
      lon = 77.5946,
      name = 'Bengaluru, India',
      days = 365,
      modelType = 'ridge',
      horizon = 7,
    } = req.body || {};

    const clampedHorizon = Math.max(3, Math.min(14, Number(horizon) || 7));
    const weatherData = await fetchHistoricalWeather(Number(lat), Number(lon), Number(days));
    const mlResult = runWeatherForecast(weatherData.series, {
      modelType,
      horizon: clampedHorizon,
    });
    const advisories = generateAdvisories(mlResult.forecast);

    res.json({
      location: { name, lat: Number(lat), lon: Number(lon) },
      dataSource: weatherData.source,
      warning: weatherData.warning || null,
      ...mlResult,
      advisories,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/upload-csv', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a CSV file.' });
    }
    const csvText = req.file.buffer.toString('utf-8');
    const modelType = String(req.body?.modelType || 'ridge');
    const horizon = Math.max(3, Math.min(14, Number(req.body?.horizon) || 7));
    const locationName = String(req.body?.name || req.file.originalname.replace(/\.csv$/i, ''));

    const series = parseWeatherCsv(csvText);
    const mlResult = runWeatherForecast(series, { modelType, horizon });
    const advisories = generateAdvisories(mlResult.forecast);

    res.json({
      location: { name: locationName, lat: null, lon: null },
      dataSource: 'csv-upload',
      warning: null,
      ...mlResult,
      advisories,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/compare', async (req, res) => {
  try {
    const { cities = [], modelType = 'ridge', horizon = 7, days = 365 } = req.body || {};
    if (!Array.isArray(cities) || cities.length === 0) {
      return res.status(400).json({ error: 'Provide at least one city to compare.' });
    }
    const limited = cities.slice(0, 4);
    const comparisons = await Promise.all(
      limited.map(async (city) => {
        const weatherData = await fetchHistoricalWeather(city.lat, city.lon, days);
        const mlResult = runWeatherForecast(weatherData.series, { modelType, horizon });
        const advisories = generateAdvisories(mlResult.forecast);
        return {
          location: city,
          dataSource: weatherData.source,
          metrics: mlResult.metrics,
          stats: mlResult.historical.stats,
          forecast: mlResult.forecast,
          comfortScore:
            advisories.domains.find((d) => d.id === 'tourism')?.comfortScore ?? 70,
        };
      })
    );
    res.json({ comparisons });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sample-csv', (_req, res) => {
  const series = generateSyntheticHistory(28.6139, 180);
  const header = 'date,temp_max,temp_min,temp_mean,precip,humidity,wind_max';
  const rows = series.map(
    (r) => `${r.date},${r.tempMax},${r.tempMin},${r.tempMean},${r.precip},${r.humidity},${r.windMax}`
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="climacast_sample_weather.csv"');
  res.send([header, ...rows].join('\n'));
});

app.listen(PORT, () => {
  console.log(`ClimaCast ML API listening on http://localhost:${PORT}`);
});
