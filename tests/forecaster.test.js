import test from 'node:test';
import assert from 'node:assert/strict';
import { runWeatherForecast } from '../server/ml/forecaster.js';
import { generateSyntheticHistory, parseWeatherCsv } from '../server/services/weatherApi.js';
import { generateAdvisories } from '../server/services/advisories.js';

test('runWeatherForecast produces valid predictions and metrics for all 3 models', () => {
  const history = generateSyntheticHistory(12.97, 240);

  for (const modelType of ['ridge', 'random_forest', 'knn']) {
    const res = runWeatherForecast(history, { modelType, horizon: 7 });
    assert.equal(res.modelType, modelType);
    assert.equal(res.forecast.length, 7);
    assert.equal(res.modelComparison.length, 3);
    assert.ok(res.featureImportance.length > 0);
    assert.ok(Number.isFinite(res.metrics.tempMean.mae));
    assert.ok(Number.isFinite(res.metrics.tempMean.rmse));
    assert.ok(res.metrics.tempMean.r2 <= 1 && res.metrics.tempMean.r2 >= -1);

    for (const day of res.forecast) {
      assert.ok(day.tempMax >= day.tempMin, 'tempMax must be >= tempMin');
      assert.ok(day.precip >= 0, 'precip must be non-negative');
      assert.ok(day.humidity >= 5 && day.humidity <= 100, 'humidity must be in [5, 100]');
      assert.ok(day.windMax >= 0, 'windMax must be non-negative');
      assert.ok(day.tempUpper >= day.tempLower, 'confidence interval upper >= lower');
    }
  }
});

test('parseWeatherCsv parses valid CSV and rejects short CSVs', () => {
  const history = generateSyntheticHistory(28.6, 60);
  const csvLines = [
    'date,temp_max,temp_min,temp_mean,precip,humidity,wind_max',
    ...history.map(
      (r) => `${r.date},${r.tempMax},${r.tempMin},${r.tempMean},${r.precip},${r.humidity},${r.windMax}`
    ),
  ];
  const parsed = parseWeatherCsv(csvLines.join('\n'));
  assert.equal(parsed.length, 60);
  assert.equal(parsed[0].date, history[0].date);

  assert.throws(() => parseWeatherCsv('date,temp\n2026-01-01,25'), /at least 45/);
});

test('generateAdvisories returns all 4 domain advisories', () => {
  const history = generateSyntheticHistory(51.5, 120);
  const res = runWeatherForecast(history, { modelType: 'ridge', horizon: 7 });
  const adv = generateAdvisories(res.forecast);

  assert.equal(adv.domains.length, 4);
  const ids = adv.domains.map((d) => d.id);
  assert.deepEqual(ids, ['agriculture', 'transportation', 'tourism', 'daily']);
  assert.equal(adv.dailyComfort.length, 7);
});
