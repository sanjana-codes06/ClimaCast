# ClimaCast

**Localized Machine Learning Weather Forecasting & Decision Support System**

ClimaCast analyzes historical weather data and predicts future weather conditions using machine learning, providing localized forecasts, accuracy metrics, anomaly detection, and domain-specific decision advisories.

## Features
- **Three ML Forecasting Models**: Ridge Regression (L2), Random Forest Ensemble, and KNN Meteorological Analogues.
- **Chronological Backtesting**: 80/20 train/test evaluation with MAE, RMSE, $R^2$, and feature importance.
- **Live & Custom Data**: Fetches historical weather from the Open-Meteo Archive & Forecast APIs (no API key required) or accepts custom CSV uploads.
- **Decision-Support Advisories**: Actionable guidance for Agriculture, Transportation, Tourism & Outdoor planning, and Everyday Activities.
- **Historical Analysis & Multi-City Comparison**: Monthly trend charts, statistical anomaly detection, and side-by-side city forecast comparisons.

## Getting Started

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`
- Run tests: `npm test`
