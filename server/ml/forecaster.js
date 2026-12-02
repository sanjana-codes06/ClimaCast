/**
 * ClimaCast Machine Learning Forecasting Engine
 *
 * Implements feature engineering, chronological backtesting (MAE, RMSE, R^2),
 * three ML regressors (Ridge Regression, Random Forest, KNN Analogues),
 * multi-day recursive forecasting with confidence intervals, and anomaly detection.
 */

const FEATURE_NAMES = [
  'sin_doy_1',
  'cos_doy_1',
  'sin_doy_2',
  'cos_doy_2',
  'lag_1',
  'lag_2',
  'lag_3',
  'lag_7',
  'roll_mean_7',
  'roll_mean_14',
  'roll_std_7',
  'prev_temp_mean',
  'prev_humidity',
  'prev_precip',
  'prev_wind',
  'prev_temp_range',
];

function dayOfYear(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 0));
  return Math.floor((d - start) / 86400000);
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mean(arr) {
  if (!arr.length) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function std(arr, m) {
  if (arr.length < 2) return 1e-6;
  const mu = m !== undefined ? m : mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mu;
    s += d * d;
  }
  return Math.sqrt(s / arr.length) || 1e-6;
}

/**
 * Extract feature vector for index `i` (requires i >= 14) for a given target key.
 */
function extractFeatures(series, i, targetKey) {
  const doy = dayOfYear(series[i].date);
  const angle1 = (2 * Math.PI * doy) / 365.25;
  const angle2 = (4 * Math.PI * doy) / 365.25;

  const lag1 = series[i - 1][targetKey];
  const lag2 = series[i - 2][targetKey];
  const lag3 = series[i - 3][targetKey];
  const lag7 = series[i - 7][targetKey];

  const win7 = [];
  for (let k = i - 7; k < i; k++) win7.push(series[k][targetKey]);
  const win14 = [];
  for (let k = i - 14; k < i; k++) win14.push(series[k][targetKey]);

  const rm7 = mean(win7);
  const rm14 = mean(win14);
  const rs7 = std(win7, rm7);

  const prev = series[i - 1];
  const prevRange = Math.max(0, prev.tempMax - prev.tempMin);

  return [
    Math.sin(angle1),
    Math.cos(angle1),
    Math.sin(angle2),
    Math.cos(angle2),
    lag1,
    lag2,
    lag3,
    lag7,
    rm7,
    rm14,
    rs7,
    prev.tempMean,
    prev.humidity,
    prev.precip,
    prev.windMax,
    prevRange,
  ];
}

function standardizeFit(X) {
  const n = X.length;
  const p = X[0].length;
  const means = new Array(p).fill(0);
  const stds = new Array(p).fill(1);

  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    means[j] = s / n;

    let sq = 0;
    for (let i = 0; i < n; i++) {
      const d = X[i][j] - means[j];
      sq += d * d;
    }
    stds[j] = Math.sqrt(sq / n) || 1;
  }

  const Z = X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
  return { Z, means, stds };
}

function standardizeApply(X, means, stds) {
  return X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
}

/**
 * Solve linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = row;
      }
    }
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }
    const pivot = Math.abs(M[col][col]) < 1e-12 ? 1e-12 : M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let k = col; k <= n; k++) {
        M[row][k] -= factor * M[col][k];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = sum / (Math.abs(M[i][i]) < 1e-12 ? 1e-12 : M[i][i]);
  }
  return x;
}

/**
 * Ridge Regression (L2 regularized linear model)
 */
function trainRidge(X, y, lambda = 8.0) {
  const { Z, means, stds } = standardizeFit(X);
  const n = Z.length;
  const p = Z[0].length;
  const yMean = mean(y);
  const yCentered = y.map((v) => v - yMean);

  const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty = new Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = Z[i];
    const yi = yCentered[i];
    for (let j = 0; j < p; j++) {
      Xty[j] += row[j] * yi;
      for (let k = j; k < p; k++) {
        XtX[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    XtX[j][j] += lambda;
    for (let k = 0; k < j; k++) {
      XtX[j][k] = XtX[k][j];
    }
  }

  const weights = solveLinearSystem(XtX, Xty);

  return {
    type: 'ridge',
    predict(Xnew) {
      const Znew = standardizeApply(Xnew, means, stds);
      return Znew.map((row) => {
        let s = yMean;
        for (let j = 0; j < p; j++) s += row[j] * weights[j];
        return s;
      });
    },
    featureImportance() {
      const absW = weights.map((w) => Math.abs(w));
      const total = absW.reduce((a, b) => a + b, 0) || 1;
      return FEATURE_NAMES.map((name, idx) => ({
        feature: name,
        importance: +(absW[idx] / total).toFixed(4),
      })).sort((a, b) => b.importance - a.importance);
    },
  };
}

/**
 * Deterministic PRNG for reproducible Random Forest training
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random Forest Regressor (ensemble of CART regression trees)
 */
function trainRandomForest(X, y, { nTrees = 18, maxDepth = 5, minLeaf = 5, seed = 42 } = {}) {
  const n = X.length;
  const p = X[0].length;
  const mTry = Math.max(3, Math.floor(Math.sqrt(p)));
  const rand = mulberry32(seed);
  const featureScores = new Array(p).fill(0);

  function buildTree(indices, depth) {
    let sum = 0;
    for (let i = 0; i < indices.length; i++) sum += y[indices[i]];
    const nodeMean = sum / indices.length;

    if (depth >= maxDepth || indices.length < minLeaf * 2) {
      return { leaf: true, value: nodeMean };
    }

    // Sample mTry features without replacement
    const featPool = Array.from({ length: p }, (_, idx) => idx);
    for (let i = featPool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = featPool[i];
      featPool[i] = featPool[j];
      featPool[j] = tmp;
    }
    const candidates = featPool.slice(0, mTry);

    let bestFeat = -1;
    let bestThresh = 0;
    let bestGain = 0;
    let bestLeft = null;
    let bestRight = null;

    let totalVar = 0;
    for (let i = 0; i < indices.length; i++) {
      const d = y[indices[i]] - nodeMean;
      totalVar += d * d;
    }

    for (const f of candidates) {
      // Sample up to 16 quantile thresholds for speed
      const vals = indices.map((idx) => X[idx][f]).sort((a, b) => a - b);
      const step = Math.max(1, Math.floor(vals.length / 16));
      for (let t = step; t < vals.length - step; t += step) {
        const thresh = (vals[t - 1] + vals[t]) * 0.5;
        let leftSum = 0;
        let leftCnt = 0;
        let rightSum = 0;
        let rightCnt = 0;

        for (let i = 0; i < indices.length; i++) {
          const idx = indices[i];
          if (X[idx][f] <= thresh) {
            leftSum += y[idx];
            leftCnt++;
          } else {
            rightSum += y[idx];
            rightCnt++;
          }
        }
        if (leftCnt < minLeaf || rightCnt < minLeaf) continue;

        const leftMean = leftSum / leftCnt;
        const rightMean = rightSum / rightCnt;
        // Gain proportional to between-group sum of squares
        const gain =
          leftCnt * (leftMean - nodeMean) ** 2 + rightCnt * (rightMean - nodeMean) ** 2;

        if (gain > bestGain) {
          bestGain = gain;
          bestFeat = f;
          bestThresh = thresh;
        }
      }
    }

    if (bestFeat === -1 || bestGain <= 1e-9) {
      return { leaf: true, value: nodeMean };
    }

    featureScores[bestFeat] += bestGain;
    bestLeft = [];
    bestRight = [];
    for (let i = 0; i < indices.length; i++) {
      const idx = indices[i];
      if (X[idx][bestFeat] <= bestThresh) bestLeft.push(idx);
      else bestRight.push(idx);
    }

    return {
      leaf: false,
      feature: bestFeat,
      threshold: bestThresh,
      left: buildTree(bestLeft, depth + 1),
      right: buildTree(bestRight, depth + 1),
    };
  }

  function predictTree(node, row) {
    let cur = node;
    while (!cur.leaf) {
      cur = row[cur.feature] <= cur.threshold ? cur.left : cur.right;
    }
    return cur.value;
  }

  const trees = [];
  for (let t = 0; t < nTrees; t++) {
    const boot = [];
    for (let i = 0; i < n; i++) boot.push(Math.floor(rand() * n));
    trees.push(buildTree(boot, 0));
  }

  return {
    type: 'random_forest',
    predict(Xnew) {
      return Xnew.map((row) => {
        let s = 0;
        for (let t = 0; t < trees.length; t++) s += predictTree(trees[t], row);
        return s / trees.length;
      });
    },
    featureImportance() {
      const total = featureScores.reduce((a, b) => a + b, 0) || 1;
      return FEATURE_NAMES.map((name, idx) => ({
        feature: name,
        importance: +(featureScores[idx] / total).toFixed(4),
      })).sort((a, b) => b.importance - a.importance);
    },
  };
}

/**
 * K-Nearest Neighbors Meteorological Analogue Forecaster
 */
function trainKNN(X, y, k = 9) {
  const { Z, means, stds } = standardizeFit(X);
  const p = Z[0].length;

  return {
    type: 'knn',
    predict(Xnew) {
      const Znew = standardizeApply(Xnew, means, stds);
      return Znew.map((q) => {
        const dists = Z.map((row, idx) => {
          let d2 = 0;
          for (let j = 0; j < p; j++) {
            // Give slightly higher weight to seasonal & recent lag features
            const w = j < 5 ? 1.5 : 1.0;
            const diff = q[j] - row[j];
            d2 += w * diff * diff;
          }
          return { d: Math.sqrt(d2), y: y[idx] };
        });
        dists.sort((a, b) => a.d - b.d);
        const topK = dists.slice(0, Math.min(k, dists.length));
        let wSum = 0;
        let ySum = 0;
        for (const item of topK) {
          const w = 1 / (item.d + 1e-4);
          wSum += w;
          ySum += w * item.y;
        }
        return ySum / (wSum || 1);
      });
    },
    featureImportance() {
      // Uniform proxy weighted by seasonal/lag emphasis
      const raw = FEATURE_NAMES.map((_, j) => (j < 5 ? 1.5 : 1.0));
      const total = raw.reduce((a, b) => a + b, 0);
      return FEATURE_NAMES.map((name, idx) => ({
        feature: name,
        importance: +(raw[idx] / total).toFixed(4),
      })).sort((a, b) => b.importance - a.importance);
    },
  };
}

function trainModelByType(modelType, X, y) {
  if (modelType === 'random_forest') return trainRandomForest(X, y);
  if (modelType === 'knn') return trainKNN(X, y);
  return trainRidge(X, y);
}

function computeMetrics(yTrue, yPred) {
  const n = yTrue.length;
  if (n === 0) return { mae: 0, rmse: 0, r2: 0 };

  let absErr = 0;
  let sqErr = 0;
  const yBar = mean(yTrue);
  let ssTot = 0;

  for (let i = 0; i < n; i++) {
    const err = yTrue[i] - yPred[i];
    absErr += Math.abs(err);
    sqErr += err * err;
    const d = yTrue[i] - yBar;
    ssTot += d * d;
  }

  const mae = absErr / n;
  const rmse = Math.sqrt(sqErr / n);
  const r2 = ssTot > 1e-9 ? 1 - sqErr / ssTot : 0;

  return {
    mae: +mae.toFixed(2),
    rmse: +rmse.toFixed(2),
    r2: +Math.max(-1, Math.min(1, r2)).toFixed(3),
  };
}

function classifyCondition({ tempMean, precip, humidity, windMax }) {
  if (precip >= 15 && windMax >= 35) return 'Stormy';
  if (precip >= 10) return 'Heavy Rain';
  if (precip >= 1.5) return tempMean <= 1 ? 'Snow / Sleet' : 'Light Rain';
  if (tempMean <= 0) return 'Frost / Freezing';
  if (humidity >= 80) return 'Cloudy';
  if (humidity >= 60) return 'Partly Cloudy';
  return 'Clear';
}

function analyzeHistorical(series) {
  const temps = series.map((d) => d.tempMean);
  const precips = series.map((d) => d.precip);
  const humids = series.map((d) => d.humidity);
  const winds = series.map((d) => d.windMax);

  const tMean = mean(temps);
  const tStd = std(temps, tMean);
  const pMean = mean(precips);
  const pStd = std(precips, pMean);
  const wMean = mean(winds);
  const wStd = std(winds, wMean);

  // Linear trend in temperature (C per 365 days)
  const n = series.length;
  const xBar = (n - 1) / 2;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xBar) * (temps[i] - tMean);
    den += (i - xBar) * (i - xBar);
  }
  const slopePerDay = den > 0 ? num / den : 0;
  const tempTrendPerYear = +(slopePerDay * 365.25).toFixed(2);

  // Monthly aggregation
  const monthMap = new Map();
  for (const row of series) {
    const ym = row.date.slice(0, 7);
    if (!monthMap.has(ym)) {
      monthMap.set(ym, { month: ym, temps: [], precips: [], humids: [], winds: [] });
    }
    const m = monthMap.get(ym);
    m.temps.push(row.tempMean);
    m.precips.push(row.precip);
    m.humids.push(row.humidity);
    m.winds.push(row.windMax);
  }

  const monthlySummary = Array.from(monthMap.values()).map((m) => ({
    month: m.month,
    avgTemp: +mean(m.temps).toFixed(1),
    totalPrecip: +m.precips.reduce((a, b) => a + b, 0).toFixed(1),
    avgHumidity: +mean(m.humids).toFixed(1),
    avgWind: +mean(m.winds).toFixed(1),
  }));

  // Anomaly detection
  const anomalies = [];
  for (const row of series) {
    const zTemp = (row.tempMean - tMean) / tStd;
    const zPrecip = (row.precip - pMean) / pStd;
    const zWind = (row.windMax - wMean) / wStd;

    if (Math.abs(zTemp) >= 2.2) {
      anomalies.push({
        date: row.date,
        type: zTemp > 0 ? 'Heat Anomaly' : 'Cold Snap',
        severity: Math.abs(zTemp) >= 2.8 ? 'High' : 'Moderate',
        value: `${row.tempMean.toFixed(1)}°C`,
        zScore: +zTemp.toFixed(2),
      });
    } else if (row.precip >= 20 && zPrecip >= 2.5) {
      anomalies.push({
        date: row.date,
        type: 'Heavy Rainfall',
        severity: row.precip >= 45 ? 'High' : 'Moderate',
        value: `${row.precip.toFixed(1)} mm`,
        zScore: +zPrecip.toFixed(2),
      });
    } else if (zWind >= 2.6 && row.windMax >= 35) {
      anomalies.push({
        date: row.date,
        type: 'High Wind Event',
        severity: row.windMax >= 55 ? 'High' : 'Moderate',
        value: `${row.windMax.toFixed(1)} km/h`,
        zScore: +zWind.toFixed(2),
      });
    }
  }

  anomalies.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));

  return {
    recordCount: series.length,
    startDate: series[0].date,
    endDate: series[series.length - 1].date,
    stats: {
      avgTemp: +tMean.toFixed(1),
      minTemp: +Math.min(...series.map((d) => d.tempMin)).toFixed(1),
      maxTemp: +Math.max(...series.map((d) => d.tempMax)).toFixed(1),
      totalPrecip: +precips.reduce((a, b) => a + b, 0).toFixed(1),
      avgHumidity: +mean(humids).toFixed(1),
      avgWind: +wMean.toFixed(1),
      tempTrendPerYear,
    },
    monthlySummary: monthlySummary.slice(-12),
    recentHistory: series.slice(-30),
    anomalies: anomalies.slice(0, 8),
  };
}

/**
 * Main entry point: runs backtest evaluation, trains full models, and generates multi-day forecast.
 */
export function runWeatherForecast(series, { modelType = 'ridge', horizon = 7 } = {}) {
  if (!Array.isArray(series) || series.length < 45) {
    throw new Error('At least 45 days of historical weather data are required for ML training.');
  }

  const cleanSeries = [...series]
    .filter((d) => d && d.date && Number.isFinite(d.tempMean))
    .sort((a, b) => a.date.localeCompare(b.date));

  const targets = ['tempMax', 'tempMin', 'tempMean', 'precip', 'humidity', 'windMax'];
  const startIdx = 14;
  const totalSamples = cleanSeries.length - startIdx;
  const splitIdx = Math.floor(totalSamples * 0.8);

  const metrics = {};
  const backtestSample = [];
  let primaryImportance = [];

  for (const target of targets) {
    const X = [];
    const y = [];
    for (let i = startIdx; i < cleanSeries.length; i++) {
      X.push(extractFeatures(cleanSeries, i, target));
      y.push(cleanSeries[i][target]);
    }

    const XTrain = X.slice(0, splitIdx);
    const yTrain = y.slice(0, splitIdx);
    const XTest = X.slice(splitIdx);
    const yTest = y.slice(splitIdx);

    const evalModel = trainModelByType(modelType, XTrain, yTrain);
    const yPred = evalModel.predict(XTest).map((v) => {
      if (target === 'precip' || target === 'windMax') return Math.max(0, v);
      if (target === 'humidity') return Math.max(5, Math.min(100, v));
      return v;
    });

    metrics[target] = computeMetrics(yTest, yPred);

    if (target === 'tempMean') {
      primaryImportance = evalModel.featureImportance().slice(0, 6);
      for (let i = 0; i < yTest.length; i++) {
        backtestSample.push({
          date: cleanSeries[startIdx + splitIdx + i].date,
          actual: +yTest[i].toFixed(1),
          predicted: +yPred[i].toFixed(1),
        });
      }
    }
  }

  // Model comparison on tempMean across all 3 algorithms
  const XTemp = [];
  const yTemp = [];
  for (let i = startIdx; i < cleanSeries.length; i++) {
    XTemp.push(extractFeatures(cleanSeries, i, 'tempMean'));
    yTemp.push(cleanSeries[i].tempMean);
  }
  const modelComparison = ['ridge', 'random_forest', 'knn'].map((mType) => {
    const m = trainModelByType(mType, XTemp.slice(0, splitIdx), yTemp.slice(0, splitIdx));
    const preds = m.predict(XTemp.slice(splitIdx));
    return {
      model: mType,
      label:
        mType === 'ridge'
          ? 'Ridge Regression'
          : mType === 'random_forest'
          ? 'Random Forest'
          : 'KNN Analogues',
      ...computeMetrics(yTemp.slice(splitIdx), preds),
    };
  });

  // Train final models on 100% of historical data
  const fullModels = {};
  for (const target of targets) {
    const X = [];
    const y = [];
    for (let i = startIdx; i < cleanSeries.length; i++) {
      X.push(extractFeatures(cleanSeries, i, target));
      y.push(cleanSeries[i][target]);
    }
    fullModels[target] = trainModelByType(modelType, X, y);
  }

  // Recursive multi-day forecast
  const buffer = cleanSeries.slice(-30).map((d) => ({ ...d }));
  const forecast = [];
  const tempRmse = metrics.tempMean.rmse || 1.5;

  for (let step = 1; step <= horizon; step++) {
    const lastDate = buffer[buffer.length - 1].date;
    const nextDate = addDays(lastDate, 1);
    const placeholder = {
      date: nextDate,
      tempMax: 0,
      tempMin: 0,
      tempMean: 0,
      precip: 0,
      humidity: 0,
      windMax: 0,
    };
    buffer.push(placeholder);
    const idx = buffer.length - 1;

    const predMax = fullModels.tempMax.predict([extractFeatures(buffer, idx, 'tempMax')])[0];
    const predMin = fullModels.tempMin.predict([extractFeatures(buffer, idx, 'tempMin')])[0];
    const predMean = fullModels.tempMean.predict([extractFeatures(buffer, idx, 'tempMean')])[0];
    const predPrecip = Math.max(
      0,
      fullModels.precip.predict([extractFeatures(buffer, idx, 'precip')])[0]
    );
    const predHumidity = Math.max(
      5,
      Math.min(100, fullModels.humidity.predict([extractFeatures(buffer, idx, 'humidity')])[0])
    );
    const predWind = Math.max(
      0,
      fullModels.windMax.predict([extractFeatures(buffer, idx, 'windMax')])[0]
    );

    const tMax = Math.max(predMax, predMin + 1.0);
    const tMin = Math.min(predMin, tMax - 1.0);
    const tMean = (predMean + (tMax + tMin) * 0.5) * 0.5;
    const band = +(1.96 * tempRmse * Math.sqrt(1 + 0.08 * step)).toFixed(1);

    const dayPred = {
      date: nextDate,
      tempMax: +tMax.toFixed(1),
      tempMin: +tMin.toFixed(1),
      tempMean: +tMean.toFixed(1),
      tempUpper: +(tMean + band).toFixed(1),
      tempLower: +(tMean - band).toFixed(1),
      precip: +predPrecip.toFixed(1),
      precipProb: Math.min(98, Math.round(predPrecip > 0.2 ? 35 + predPrecip * 4.5 : predHumidity * 0.3)),
      humidity: +predHumidity.toFixed(0),
      windMax: +predWind.toFixed(1),
      condition: classifyCondition({
        tempMean: tMean,
        precip: predPrecip,
        humidity: predHumidity,
        windMax: predWind,
      }),
    };

    buffer[idx] = dayPred;
    forecast.push(dayPred);
  }

  return {
    modelType,
    horizon,
    metrics,
    modelComparison,
    featureImportance: primaryImportance,
    backtestSample: backtestSample.slice(-30),
    historical: analyzeHistorical(cleanSeries),
    forecast,
  };
}
