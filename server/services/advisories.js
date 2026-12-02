/**
 * Domain-Specific Decision Support Engine
 * Translates localized ML weather predictions into actionable advisories for:
 * - Agriculture
 * - Transportation
 * - Tourism & Outdoor Planning
 * - Everyday Activities
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function generateAdvisories(forecast) {
  if (!Array.isArray(forecast) || forecast.length === 0) {
    return { summary: [], daily: [] };
  }

  const totalPrecip = forecast.reduce((s, d) => s + d.precip, 0);
  const maxTemp = Math.max(...forecast.map((d) => d.tempMax));
  const minTemp = Math.min(...forecast.map((d) => d.tempMin));
  const maxWind = Math.max(...forecast.map((d) => d.windMax));
  const avgHumidity = forecast.reduce((s, d) => s + d.humidity, 0) / forecast.length;
  const rainyDays = forecast.filter((d) => d.precip >= 1.5).length;

  // 1. Agriculture Advisory
  const agRisks = [];
  let agStatus = 'Optimal';
  if (minTemp <= 2) {
    agRisks.push(`Frost risk detected (lows down to ${minTemp}°C) — protect sensitive crops.`);
    agStatus = 'Caution';
  }
  if (maxTemp >= 35) {
    agRisks.push(`Heat stress expected (highs up to ${maxTemp}°C) — schedule early-morning irrigation.`);
    agStatus = 'Warning';
  }
  if (totalPrecip < 5) {
    agRisks.push(`Low rainfall (${totalPrecip.toFixed(1)} mm total) — supplemental irrigation recommended.`);
    if (agStatus === 'Optimal') agStatus = 'Advisory';
  } else if (totalPrecip > 50) {
    agRisks.push(`Heavy cumulative rainfall (${totalPrecip.toFixed(1)} mm) — check field drainage and delay fertilizer application.`);
    agStatus = 'Warning';
  }
  const lowWindDays = forecast.filter((d) => d.windMax < 18 && d.precip < 1).map((d) => d.date);
  if (lowWindDays.length > 0) {
    agRisks.push(`Best spraying/seeding windows (calm & dry): ${lowWindDays.slice(0, 3).join(', ')}.`);
  }
  if (agRisks.length === 0) {
    agRisks.push('Balanced moisture and mild temperatures favor standard field operations.');
  }

  // 2. Transportation Advisory
  const transRisks = [];
  let transStatus = 'Clear';
  const heavyRainDays = forecast.filter((d) => d.precip >= 10);
  const windyDays = forecast.filter((d) => d.windMax >= 35);
  const freezeDays = forecast.filter((d) => d.tempMin <= 0);

  if (heavyRainDays.length > 0) {
    transRisks.push(
      `Reduced visibility & wet braking hazards on ${heavyRainDays.map((d) => d.date).join(', ')}.`
    );
    transStatus = 'Caution';
  }
  if (windyDays.length > 0) {
    transRisks.push(
      `Strong crosswinds (${maxWind.toFixed(0)} km/h peak) — exercise care for high-profile vehicles.`
    );
    transStatus = 'Warning';
  }
  if (freezeDays.length > 0) {
    transRisks.push(
      `Sub-zero overnight lows (${minTemp}°C) — watch for black ice on bridges and rural roads.`
    );
    transStatus = 'Warning';
  }
  if (transRisks.length === 0) {
    transRisks.push('Dry road conditions and moderate winds expected across the forecast window.');
  }

  // 3. Tourism & Outdoor Advisory
  const dailyComfort = forecast.map((d) => {
    let score = 100;
    // Ideal temp around 22C
    score -= Math.abs(d.tempMean - 22) * 2.2;
    score -= d.precip * 3.0;
    if (d.windMax > 25) score -= (d.windMax - 25) * 0.8;
    if (d.humidity > 80) score -= (d.humidity - 80) * 0.6;
    return { date: d.date, score: Math.round(clamp(score, 10, 100)), condition: d.condition };
  });

  const bestDay = [...dailyComfort].sort((a, b) => b.score - a.score)[0];
  const avgComfort = Math.round(dailyComfort.reduce((s, d) => s + d.score, 0) / dailyComfort.length);
  const tourStatus = avgComfort >= 75 ? 'Great' : avgComfort >= 55 ? 'Moderate' : 'Poor';
  const tourRisks = [
    `Overall outdoor comfort index: ${avgComfort}/100. Best day for outdoor activities: ${bestDay.date} (${bestDay.condition}, ${bestDay.score}/100).`,
  ];
  if (rainyDays >= 3) {
    tourRisks.push(`${rainyDays} rainy days expected — prioritize indoor cultural or museum itineraries.`);
  }

  // 4. Everyday Activities Advisory
  const dailyRisks = [];
  let dailyStatus = 'Comfortable';
  if (rainyDays > 0) {
    dailyRisks.push(`Pack an umbrella on ${rainyDays} day(s) with measurable rain forecast.`);
    dailyStatus = 'Plan Ahead';
  }
  if (maxTemp - minTemp >= 12) {
    dailyRisks.push('Large day-to-night temperature swings — dress in breathable layers.');
  }
  if (avgHumidity >= 75) {
    dailyRisks.push(`Elevated humidity (${avgHumidity.toFixed(0)}% avg) — slower outdoor laundry drying.`);
  }
  if (dailyRisks.length === 0) {
    dailyRisks.push('Pleasant conditions for commuting, outdoor exercise, and errands.');
  }

  return {
    domains: [
      {
        id: 'agriculture',
        title: 'Agriculture',
        status: agStatus,
        highlights: agRisks,
      },
      {
        id: 'transportation',
        title: 'Transportation',
        status: transStatus,
        highlights: transRisks,
      },
      {
        id: 'tourism',
        title: 'Tourism & Outdoor',
        status: tourStatus,
        highlights: tourRisks,
        comfortScore: avgComfort,
        bestDay: bestDay.date,
      },
      {
        id: 'daily',
        title: 'Everyday Activities',
        status: dailyStatus,
        highlights: dailyRisks,
      },
    ],
    dailyComfort,
  };
}
