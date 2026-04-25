import express from "express";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    message: "StockAIWeb API is running",
    health: "/api/health",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Backend Node.js dang chay thanh cong.",
  });
});

app.post("/api/forecast", (req, res) => {
  const body = req.body || {};
  const symbol = String(body.symbol || "VNM").toUpperCase();

  const historicalData = [
    { date: "2020-01-01", close: 86000 },
    { date: "2021-01-01", close: 102000 },
    { date: "2022-01-01", close: 68000 },
    { date: "2023-01-01", close: 71000 },
    { date: "2024-01-01", close: 63000 },
    { date: "2025-01-01", close: 56000 },
    { date: "2026-01-01", close: 62000 }
  ];

  const forecastData = [
    { date: "2026-04-01", forecast: 57000 },
    { date: "2026-05-01", forecast: 58000 },
    { date: "2026-06-01", forecast: 60000 },
    { date: "2026-07-01", forecast: 61000 },
    { date: "2026-08-01", forecast: 62000 },
    { date: "2026-09-01", forecast: 63000 },
    { date: "2026-10-01", forecast: 65000 },
    { date: "2026-11-01", forecast: 67000 },
    { date: "2026-12-01", forecast: 70000 },
    { date: "2027-01-01", forecast: 67000 },
    { date: "2027-02-01", forecast: 65000 },
    { date: "2027-03-01", forecast: 62000 }
  ];

  res.json({
    symbol,
    source: "Du lieu demo on dinh",
    selectedModel: "Demo Forecast",
    metrics: {
      model: "Demo Forecast",
      mape: 0.09,
      mae: 4200,
      rmse: 5600
    },
    modelComparison: [
      { model: "Naive Forecast", mape: 0.12, mae: 5800, rmse: 7200 },
      { model: "Moving Average", mape: 0.1, mae: 4900, rmse: 6300 },
      { model: "Demo Forecast", mape: 0.09, mae: 4200, rmse: 5600 }
    ],
    historicalData,
    forecastData,
    summary: `Voi ma ${symbol}, he thong dang hien thi ban demo du bao on dinh. Ket qua chi phuc vu hoc tap, khong phai khuyen nghi dau tu.`
  });
});

app.listen(PORT, () => {
  console.log(`StockAIWeb backend running at http://localhost:${PORT}`);
});