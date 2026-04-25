import express from "express";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const STOCKS = [
  {
    symbol: "VNM",
    name: "Vinamilk",
    sector: "Consumer Staples",
    exchange: "HOSE",
    basePrice: 65000,
    volumeBase: 1200000,
    trend: 0.0007,
    volatility: 0.018,
  },
  {
    symbol: "FPT",
    name: "FPT Corporation",
    sector: "Information Technology",
    exchange: "HOSE",
    basePrice: 105000,
    volumeBase: 1800000,
    trend: 0.0012,
    volatility: 0.022,
  },
  {
    symbol: "HPG",
    name: "Hoa Phat Group",
    sector: "Materials",
    exchange: "HOSE",
    basePrice: 28500,
    volumeBase: 2200000,
    trend: 0.0009,
    volatility: 0.028,
  },
  {
    symbol: "VCB",
    name: "Vietcombank",
    sector: "Banking",
    exchange: "HOSE",
    basePrice: 90000,
    volumeBase: 900000,
    trend: 0.0006,
    volatility: 0.015,
  },
  {
    symbol: "MWG",
    name: "Mobile World Investment",
    sector: "Retail",
    exchange: "HOSE",
    basePrice: 52000,
    volumeBase: 1500000,
    trend: 0.0005,
    volatility: 0.026,
  },
  {
    symbol: "VIC",
    name: "Vingroup",
    sector: "Real Estate",
    exchange: "HOSE",
    basePrice: 45000,
    volumeBase: 1100000,
    trend: 0.0003,
    volatility: 0.03,
  },
  {
    symbol: "SSI",
    name: "SSI Securities",
    sector: "Financial Services",
    exchange: "HOSE",
    basePrice: 36000,
    volumeBase: 1700000,
    trend: 0.0008,
    volatility: 0.027,
  },
  {
    symbol: "BID",
    name: "BIDV",
    sector: "Banking",
    exchange: "HOSE",
    basePrice: 47000,
    volumeBase: 1000000,
    trend: 0.0005,
    volatility: 0.017,
  },
  {
    symbol: "MSN",
    name: "Masan Group",
    sector: "Consumer Staples",
    exchange: "HOSE",
    basePrice: 72000,
    volumeBase: 850000,
    trend: 0.0004,
    volatility: 0.023,
  },
  {
    symbol: "PNJ",
    name: "Phu Nhuan Jewelry",
    sector: "Retail",
    exchange: "HOSE",
    basePrice: 93000,
    volumeBase: 600000,
    trend: 0.0007,
    volatility: 0.02,
  },
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function parseDate(value, fallback) {
  const parsed = new Date(value || fallback);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(fallback);
  }
  return parsed;
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function formatDate(date, frequency) {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());

  if (frequency === "hour") {
    return `${year}-${month}-${day} ${hour}:00`;
  }

  return `${year}-${month}-${day}`;
}

function addPeriod(date, frequency, amount) {
  const next = new Date(date);

  if (frequency === "hour") {
    next.setHours(next.getHours() + amount);
  } else if (frequency === "day") {
    next.setDate(next.getDate() + amount);
  } else if (frequency === "week") {
    next.setDate(next.getDate() + amount * 7);
  } else {
    next.setMonth(next.getMonth() + amount);
  }

  return next;
}

function getMaxHistoricalPoints(frequency) {
  if (frequency === "hour") return 240;
  if (frequency === "day") return 360;
  if (frequency === "week") return 260;
  return 144;
}

function getMaxHorizon(frequency) {
  if (frequency === "hour") return 72;
  if (frequency === "day") return 180;
  if (frequency === "week") return 104;
  return 36;
}

function getStock(symbol) {
  const cleanSymbol = String(symbol || "VNM").trim().toUpperCase();
  return STOCKS.find((item) => item.symbol === cleanSymbol) || STOCKS[0];
}

function generateDates(startDate, endDate, frequency) {
  const start = parseDate(startDate, "2020-01-01");
  const end = parseDate(endDate, new Date().toISOString().slice(0, 10));
  const safeStart = start > end ? end : start;
  const maxPoints = getMaxHistoricalPoints(frequency);

  const dates = [];
  let current = new Date(end);

  while (current >= safeStart && dates.length < maxPoints) {
    dates.push(new Date(current));
    current = addPeriod(current, frequency, -1);
  }

  while (dates.length < 30) {
    const lastDate = dates.length ? dates[dates.length - 1] : new Date(end);
    dates.push(addPeriod(lastDate, frequency, -1));
  }

  return dates.reverse();
}

function generateHistoricalData(stock, startDate, endDate, frequency) {
  const dates = generateDates(startDate, endDate, frequency);
  const result = [];

  let previousClose = stock.basePrice;

  dates.forEach((date, index) => {
    const longCycle = Math.sin(index / 8) * stock.basePrice * stock.volatility * 2.4;
    const shortCycle = Math.cos(index / 17) * stock.basePrice * stock.volatility * 1.6;
    const drift = stock.basePrice * stock.trend * index;
    const microShock = Math.sin(index * 1.73 + stock.symbol.length) * stock.basePrice * stock.volatility * 0.75;

    const close = Math.round(
      clamp(
        stock.basePrice + drift + longCycle + shortCycle + microShock,
        stock.basePrice * 0.45,
        stock.basePrice * 1.85
      )
    );

    const open = Math.round(previousClose + (close - previousClose) * 0.35);
    const high = Math.round(Math.max(open, close) * (1 + stock.volatility * 0.85));
    const low = Math.round(Math.min(open, close) * (1 - stock.volatility * 0.85));
    const volumeWave = 0.75 + Math.abs(Math.sin(index / 3)) * 0.9;
    const volume = Math.round(stock.volumeBase * volumeWave);

    result.push({
      date: formatDate(date, frequency),
      open,
      high,
      low,
      close,
      volume,
    });

    previousClose = close;
  });

  return result;
}

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values) {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = mean(values.map((value) => Math.pow(value - avg, 2)));
  return Math.sqrt(variance);
}

function calcMAPE(actual, predicted) {
  const errors = actual.map((value, index) => {
    if (!value) return 0;
    return Math.abs((value - predicted[index]) / value);
  });

  return mean(errors);
}

function calcMAE(actual, predicted) {
  return mean(actual.map((value, index) => Math.abs(value - predicted[index])));
}

function calcRMSE(actual, predicted) {
  return Math.sqrt(mean(actual.map((value, index) => Math.pow(value - predicted[index], 2))));
}

function predictMovingAverage(train, steps) {
  const closes = train.map((row) => row.close);
  const window = Math.min(8, closes.length);
  const average = mean(closes.slice(-window));

  return Array.from({ length: steps }, () => Math.round(average));
}

function predictLinearTrend(train, steps) {
  const closes = train.map((row) => row.close);
  const first = closes[0];
  const last = closes[closes.length - 1];
  const slope = (last - first) / Math.max(1, closes.length - 1);

  return Array.from({ length: steps }, (_, index) => {
    return Math.max(1000, Math.round(last + slope * (index + 1)));
  });
}

function predictMomentum(train, steps) {
  const closes = train.map((row) => row.close);
  const recent = closes.slice(-10);
  const returns = [];

  for (let index = 1; index < recent.length; index += 1) {
    returns.push((recent[index] - recent[index - 1]) / recent[index - 1]);
  }

  const avgReturn = clamp(mean(returns), -0.025, 0.025);
  let current = closes[closes.length - 1];

  return Array.from({ length: steps }, () => {
    current = current * (1 + avgReturn);
    return Math.max(1000, Math.round(current));
  });
}

function predictAdaptiveEnsemble(train, steps) {
  const moving = predictMovingAverage(train, steps);
  const trend = predictLinearTrend(train, steps);
  const momentum = predictMomentum(train, steps);

  return Array.from({ length: steps }, (_, index) => {
    const value = moving[index] * 0.25 + trend[index] * 0.4 + momentum[index] * 0.35;
    return Math.max(1000, Math.round(value));
  });
}

function getModelPredictions(model, train, steps) {
  if (model === "Moving Average") return predictMovingAverage(train, steps);
  if (model === "Linear Trend") return predictLinearTrend(train, steps);
  if (model === "Momentum Model") return predictMomentum(train, steps);
  return predictAdaptiveEnsemble(train, steps);
}

function evaluateModels(history) {
  const testSize = Math.min(18, Math.max(6, Math.floor(history.length * 0.2)));
  const train = history.slice(0, history.length - testSize);
  const test = history.slice(history.length - testSize);
  const actual = test.map((row) => row.close);

  const modelNames = [
    "Moving Average",
    "Linear Trend",
    "Momentum Model",
    "Adaptive Ensemble",
  ];

  const comparison = modelNames.map((model) => {
    const predictions = getModelPredictions(model, train, testSize);

    return {
      model,
      mape: Number(calcMAPE(actual, predictions).toFixed(4)),
      mae: Math.round(calcMAE(actual, predictions)),
      rmse: Math.round(calcRMSE(actual, predictions)),
    };
  });

  comparison.sort((a, b) => a.mape - b.mape);

  return {
    modelComparison: comparison,
    selectedModel: comparison[0].model,
    metrics: comparison[0],
  };
}

function calculateAnalytics(history, forecastData, metrics) {
  const closes = history.map((row) => row.close);
  const latestPrice = closes[closes.length - 1];
  const firstPrice = closes[0];
  const forecastPrice = forecastData[forecastData.length - 1].forecast;

  const periodReturnPct = ((latestPrice - firstPrice) / firstPrice) * 100;
  const expectedReturnPct = ((forecastPrice - latestPrice) / latestPrice) * 100;

  const returns = [];
  for (let index = 1; index < closes.length; index += 1) {
    returns.push((closes[index] - closes[index - 1]) / closes[index - 1]);
  }

  const volatilityPct = standardDeviation(returns) * 100;
  const trendStrength = clamp(Math.abs(periodReturnPct) / 2, 0, 100);

  let trendSignal = "Neutral";
  if (expectedReturnPct > 3) trendSignal = "Bullish";
  if (expectedReturnPct < -3) trendSignal = "Bearish";

  let riskLevel = "Low";
  if (volatilityPct > 2.2) riskLevel = "Medium";
  if (volatilityPct > 3.5) riskLevel = "High";

  const confidenceScore = Math.round(
    clamp(92 - metrics.mape * 100 - volatilityPct * 5, 45, 94)
  );

  return {
    latestPrice,
    forecastPrice,
    expectedReturnPct: Number(expectedReturnPct.toFixed(2)),
    periodReturnPct: Number(periodReturnPct.toFixed(2)),
    volatilityPct: Number(volatilityPct.toFixed(2)),
    trendStrength: Number(trendStrength.toFixed(2)),
    trendSignal,
    riskLevel,
    confidenceScore,
  };
}

function makeForecast(history, frequency, horizon, selectedModel, metrics, riskLevel) {
  const steps = Math.max(1, horizon);
  const rawForecast = getModelPredictions(selectedModel, history, steps);
  const lastDate = history[history.length - 1].date.split(" ")[0];
  const currentDate = parseDate(lastDate, new Date().toISOString().slice(0, 10));

  const riskMultiplier = riskLevel === "High" ? 1.45 : riskLevel === "Medium" ? 1.15 : 0.9;
  const baseBand = clamp(metrics.mape * riskMultiplier, 0.035, 0.18);

  return rawForecast.map((value, index) => {
    const nextDate = addPeriod(currentDate, frequency, index + 1);
    const bandWidth = baseBand * (1 + index / Math.max(1, steps));

    return {
      date: formatDate(nextDate, frequency),
      forecast: Math.round(value),
      lower: Math.round(value * (1 - bandWidth)),
      upper: Math.round(value * (1 + bandWidth)),
    };
  });
}

function makeInsights(stock, analytics, selectedModel) {
  const directionText =
    analytics.trendSignal === "Bullish"
      ? "xu hướng tích cực"
      : analytics.trendSignal === "Bearish"
      ? "áp lực giảm"
      : "trạng thái cân bằng";

  const riskText =
    analytics.riskLevel === "High"
      ? "biến động cao, cần quản trị rủi ro chặt chẽ"
      : analytics.riskLevel === "Medium"
      ? "biến động trung bình, phù hợp theo dõi thêm tín hiệu xác nhận"
      : "biến động thấp, cấu trúc giá tương đối ổn định";

  return {
    summary: `${stock.symbol} đang thể hiện ${directionText} trong khung dữ liệu được chọn. Mô hình ${selectedModel} dự báo mức thay đổi kỳ vọng khoảng ${analytics.expectedReturnPct}% ở cuối kỳ.`,
    diagnosis: `Độ biến động hiện ở mức ${analytics.riskLevel}. Hệ thống ghi nhận ${riskText}. Confidence Score đạt ${analytics.confidenceScore}/100.`,
    actionView: `Theo dõi vùng giá dự báo cuối kỳ quanh ${analytics.forecastPrice.toLocaleString("vi-VN")} đ. Kết quả là phân tích định lượng và không cấu thành khuyến nghị mua bán.`,
  };
}

app.get("/", (req, res) => {
  res.json({
    message: "StockAIWeb Pro API is running",
    endpoints: ["/api/health", "/api/stocks", "/api/forecast"],
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "StockAIWeb Pro API",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/stocks", (req, res) => {
  res.json({
    stocks: STOCKS.map((stock) => ({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      exchange: stock.exchange,
    })),
  });
});

app.post("/api/forecast", (req, res) => {
  try {
    const {
      symbol = "VNM",
      startDate = "2020-01-01",
      endDate = new Date().toISOString().slice(0, 10),
      frequency = "month",
      horizon = 12,
    } = req.body || {};

    const cleanFrequency = ["hour", "day", "week", "month"].includes(frequency)
      ? frequency
      : "month";

    const stock = getStock(symbol);
    const maxHorizon = getMaxHorizon(cleanFrequency);
    const safeHorizon = Math.max(1, Math.min(Number(horizon) || 12, maxHorizon));

    const historicalData = generateHistoricalData(stock, startDate, endDate, cleanFrequency);
    const evaluation = evaluateModels(historicalData);

    const temporaryForecast = makeForecast(
      historicalData,
      cleanFrequency,
      safeHorizon,
      evaluation.selectedModel,
      evaluation.metrics,
      "Medium"
    );

    const analytics = calculateAnalytics(
      historicalData,
      temporaryForecast,
      evaluation.metrics
    );

    const forecastData = makeForecast(
      historicalData,
      cleanFrequency,
      safeHorizon,
      evaluation.selectedModel,
      evaluation.metrics,
      analytics.riskLevel
    );

    const finalAnalytics = calculateAnalytics(
      historicalData,
      forecastData,
      evaluation.metrics
    );

    const insights = makeInsights(stock, finalAnalytics, evaluation.selectedModel);

    res.json({
      symbol: stock.symbol,
      companyName: stock.name,
      sector: stock.sector,
      exchange: stock.exchange,
      frequency: cleanFrequency,
      horizon: safeHorizon,
      selectedModel: evaluation.selectedModel,
      metrics: evaluation.metrics,
      modelComparison: evaluation.modelComparison,
      latestPrice: finalAnalytics.latestPrice,
      forecastPrice: finalAnalytics.forecastPrice,
      expectedReturnPct: finalAnalytics.expectedReturnPct,
      periodReturnPct: finalAnalytics.periodReturnPct,
      volatilityPct: finalAnalytics.volatilityPct,
      trendStrength: finalAnalytics.trendStrength,
      trendSignal: finalAnalytics.trendSignal,
      riskLevel: finalAnalytics.riskLevel,
      confidenceScore: finalAnalytics.confidenceScore,
      insights,
      historicalData,
      forecastData,
    });
  } catch (error) {
    res.status(500).json({
      message: "Forecast engine failed.",
      detail: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`StockAIWeb Pro API running at http://localhost:${PORT}`);
});