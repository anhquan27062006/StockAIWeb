import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const FALLBACK_STOCKS = [
  { symbol: "VNM", name: "Vinamilk", sector: "Consumer Staples", exchange: "HOSE" },
  { symbol: "FPT", name: "FPT Corporation", sector: "Information Technology", exchange: "HOSE" },
  { symbol: "HPG", name: "Hoa Phat Group", sector: "Materials", exchange: "HOSE" },
  { symbol: "VCB", name: "Vietcombank", sector: "Banking", exchange: "HOSE" },
  { symbol: "MWG", name: "Mobile World Investment", sector: "Retail", exchange: "HOSE" },
];

const TABS = [
  { key: "overview", label: "Overview", icon: "📊" },
  { key: "studio", label: "Forecast Studio", icon: "⚙️" },
  { key: "analytics", label: "Analytics", icon: "📈" },
  { key: "insights", label: "Insights", icon: "🧠" },
];

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

function formatCompact(value) {
  const number = Number(value || 0);

  if (number >= 1000000) {
    return `${(number / 1000000).toFixed(1)}M`;
  }

  if (number >= 1000) {
    return `${(number / 1000).toFixed(1)}K`;
  }

  return String(Math.round(number));
}

function getTone(value) {
  if (value === "Bullish" || value === "Low") return "positive";
  if (value === "Bearish" || value === "High") return "negative";
  if (value === "Medium") return "warning";
  return "neutral";
}

function getTrendText(value) {
  if (value === "Bullish") return "Tăng";
  if (value === "Bearish") return "Giảm";
  return "Trung tính";
}

function getFrequencyLabel(value) {
  if (value === "hour") return "Hourly";
  if (value === "day") return "Daily";
  if (value === "week") return "Weekly";
  return "Monthly";
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;

  const visibleItems = payload.filter(
    (item) => item.value !== null && item.value !== undefined
  );

  return (
    <div className="custom-tooltip">
      <div className="tooltip-title">{label}</div>

      {visibleItems.map((item) => (
        <div className="tooltip-row" key={`${item.dataKey}-${item.name}`}>
          <span className="tooltip-dot" style={{ background: item.color }} />
          <span>{item.name}</span>
          <strong>
            {item.dataKey === "volume"
              ? formatNumber(item.value)
              : item.dataKey === "changePct"
              ? `${Number(item.value).toFixed(2)}%`
              : formatMoney(item.value)}
          </strong>
        </div>
      ))}
    </div>
  );
}

function MetricCard({ label, value, sub, tone }) {
  return (
    <div className={`metric-card ${tone || ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}

function EmptyState({ onRun }) {
  return (
    <section className="empty-state">
      <div className="empty-icon">📈</div>
      <h2>Ready for Interactive Forecasting</h2>
      <p>
        Chọn cổ phiếu, khoảng thời gian, tần suất và số kỳ dự báo. Hệ thống sẽ tạo dashboard
        gồm biểu đồ lịch sử, vùng dự báo, metric, benchmark mô hình và phần nhận định.
      </p>
      <button onClick={onRun}>Run Forecast</button>
    </section>
  );
}

function PriceDashboardChart({ result }) {
  const chartData = useMemo(() => {
    if (!result) return [];

    const history = result.historicalData.slice(-90);
    const lastHistory = history[history.length - 1];

    const historyRows = history.map((row) => ({
      date: row.date,
      historical: row.close,
      forecast: null,
      lower: null,
      upper: null,
      volume: row.volume,
    }));

    const connectPoint = lastHistory
      ? {
          date: lastHistory.date,
          historical: lastHistory.close,
          forecast: lastHistory.close,
          lower: lastHistory.close,
          upper: lastHistory.close,
          volume: lastHistory.volume,
        }
      : null;

    const forecastRows = result.forecastData.map((row) => ({
      date: row.date,
      historical: null,
      forecast: row.forecast,
      lower: row.lower,
      upper: row.upper,
      volume: null,
    }));

    return connectPoint
      ? [...historyRows, connectPoint, ...forecastRows]
      : [...historyRows, ...forecastRows];
  }, [result]);

  if (!result) return null;

  const forecastStart = result.forecastData[0]?.date;
  const latest = result.historicalData[result.historicalData.length - 1];
  const finalForecast = result.forecastData[result.forecastData.length - 1];

  return (
    <div className="chart-card main-chart-card">
      <div className="card-heading">
        <div>
          <h2>Price Forecast Dashboard</h2>
          <p>Hover để xem chi tiết từng mốc. Kéo thanh dưới biểu đồ để zoom vùng dữ liệu.</p>
        </div>

        <div className="chart-summary">
          <div>
            <span>Latest</span>
            <strong>{formatMoney(latest?.close)}</strong>
          </div>
          <div>
            <span>Forecast</span>
            <strong>{formatMoney(finalForecast?.forecast)}</strong>
          </div>
          <div>
            <span>Upper</span>
            <strong>{formatMoney(finalForecast?.upper)}</strong>
          </div>
          <div>
            <span>Lower</span>
            <strong>{formatMoney(finalForecast?.lower)}</strong>
          </div>
        </div>
      </div>

      <div className="chart-container large">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={28} />
            <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: "#64748b" }} width={70} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />

            {forecastStart && (
              <ReferenceLine
                x={forecastStart}
                stroke="#f59e0b"
                strokeDasharray="6 6"
                label={{
                  value: "Forecast Start",
                  position: "top",
                  fill: "#d97706",
                  fontSize: 12,
                }}
              />
            )}

            <Line
              type="monotone"
              dataKey="historical"
              name="Historical Price"
              stroke="#0f172a"
              strokeWidth={3}
              dot={false}
              connectNulls={false}
            />

            <Line
              type="monotone"
              dataKey="forecast"
              name="Forecast"
              stroke="#2563eb"
              strokeWidth={3}
              strokeDasharray="7 7"
              dot={{ r: 4, strokeWidth: 2 }}
              connectNulls
            />

            <Line
              type="monotone"
              dataKey="upper"
              name="Upper Band"
              stroke="#93c5fd"
              strokeWidth={2}
              dot={false}
              connectNulls
            />

            <Line
              type="monotone"
              dataKey="lower"
              name="Lower Band"
              stroke="#93c5fd"
              strokeWidth={2}
              dot={false}
              connectNulls
            />

            <Brush
              dataKey="date"
              height={28}
              stroke="#2563eb"
              travellerWidth={12}
              tickFormatter={(value) => String(value).slice(5)}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ForecastBarChart({ result }) {
  if (!result) return null;

  const forecastValues = result.forecastData.map((item) => item.forecast);
  const minForecast = Math.min(...forecastValues);
  const maxForecast = Math.max(...forecastValues);

  const rawRange = maxForecast - minForecast;
  const safeRange = rawRange === 0 ? maxForecast * 0.02 : rawRange;

  const padding = Math.max(safeRange * 0.45, 800);
  const yMin = Math.max(0, Math.floor(minForecast - padding));
  const yMax = Math.ceil(maxForecast + padding);

  const averageForecast =
    forecastValues.reduce((sum, value) => sum + value, 0) / forecastValues.length;

  const enhancedData = result.forecastData.map((item, index) => {
    const previousValue =
      index === 0
        ? result.latestPrice || item.forecast
        : result.forecastData[index - 1].forecast;

    const changePct = previousValue
      ? ((item.forecast - previousValue) / previousValue) * 100
      : 0;

    return {
      ...item,
      changePct: Number(changePct.toFixed(2)),
      average: Math.round(averageForecast),
    };
  });

  return (
    <div className="chart-card">
      <div className="card-heading compact">
        <div>
          <h2>Forecast Distribution</h2>
          <p>
            Biểu đồ dự báo theo từng kỳ. Trục Y được tự động thu hẹp theo vùng giá dự báo
            để thể hiện rõ mức chênh lệch giữa các kỳ.
          </p>
        </div>
      </div>

      <div className="forecast-stat-row">
        <div>
          <span>Min Forecast</span>
          <strong>{formatMoney(minForecast)}</strong>
        </div>
        <div>
          <span>Average Forecast</span>
          <strong>{formatMoney(averageForecast)}</strong>
        </div>
        <div>
          <span>Max Forecast</span>
          <strong>{formatMoney(maxForecast)}</strong>
        </div>
        <div>
          <span>Range</span>
          <strong>{formatMoney(maxForecast - minForecast)}</strong>
        </div>
      </div>

      <div className="chart-container medium">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={enhancedData} margin={{ top: 24, right: 28, bottom: 24, left: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />

            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={18} />

            <YAxis
              domain={[yMin, yMax]}
              tickFormatter={formatCompact}
              tick={{ fontSize: 11, fill: "#64748b" }}
              width={72}
            />

            <Tooltip content={<CustomTooltip />} />

            <Legend />

            <ReferenceLine
              y={Math.round(averageForecast)}
              stroke="#f59e0b"
              strokeDasharray="6 6"
              label={{
                value: "Average",
                position: "insideTopRight",
                fill: "#d97706",
                fontSize: 12,
              }}
            />

            <Bar
              dataKey="forecast"
              name="Forecast Price"
              fill="#60a5fa"
              radius={[8, 8, 0, 0]}
              barSize={48}
            />

            <Line
              type="monotone"
              dataKey="forecast"
              name="Forecast Trend"
              stroke="#1d4ed8"
              strokeWidth={3}
              dot={{ r: 4, strokeWidth: 2, fill: "#ffffff" }}
              activeDot={{ r: 7 }}
            />

            <Line
              type="monotone"
              dataKey="average"
              name="Average Forecast"
              stroke="#f59e0b"
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={false}
            />

            <Brush
              dataKey="date"
              height={26}
              stroke="#2563eb"
              travellerWidth={12}
              tickFormatter={(value) => String(value).slice(5)}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function VolumeChart({ result }) {
  if (!result) return null;

  const volumeData = result.historicalData.slice(-70);

  return (
    <div className="chart-card">
      <div className="card-heading compact">
        <div>
          <h2>Volume Profile</h2>
          <p>Khối lượng giao dịch trong vùng dữ liệu gần nhất.</p>
        </div>
      </div>

      <div className="chart-container medium">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={volumeData} margin={{ top: 20, right: 24, bottom: 20, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={20} />
            <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: "#64748b" }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Bar dataKey="volume" name="Volume" fill="#1d4ed8" radius={[8, 8, 0, 0]} />
            <Brush
              dataKey="date"
              height={24}
              stroke="#2563eb"
              travellerWidth={10}
              tickFormatter={(value) => String(value).slice(5)}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ControlPanel({
  stocks,
  selectedStock,
  symbol,
  setSymbol,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  frequency,
  setFrequency,
  horizon,
  setHorizon,
  runForecast,
  loading,
}) {
  return (
    <section className="control-panel">
      <div className="field wide">
        <label>Stock Universe</label>
        <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
          {stocks.map((stock) => (
            <option value={stock.symbol} key={stock.symbol}>
              {stock.symbol} — {stock.name}
            </option>
          ))}
        </select>
        <small>
          {selectedStock?.sector} · {selectedStock?.exchange}
        </small>
      </div>

      <div className="field">
        <label>Start Date</label>
        <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </div>

      <div className="field">
        <label>End Date</label>
        <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
      </div>

      <div className="field">
        <label>Frequency</label>
        <select value={frequency} onChange={(event) => setFrequency(event.target.value)}>
          <option value="hour">Hourly</option>
          <option value="day">Daily</option>
          <option value="week">Weekly</option>
          <option value="month">Monthly</option>
        </select>
      </div>

      <div className="field">
        <label>Forecast Horizon</label>
        <input
          type="number"
          min="1"
          max="180"
          value={horizon}
          onChange={(event) => setHorizon(event.target.value)}
        />
      </div>

      <button className="panel-run-button" onClick={runForecast} disabled={loading}>
        {loading ? "Running..." : "Run"}
      </button>
    </section>
  );
}

function AutoMLPipeline() {
  const steps = [
    { title: "Load Data", desc: "Nạp dữ liệu giá và khối lượng." },
    { title: "Generate Features", desc: "Tạo đặc trưng xu hướng và biến động." },
    { title: "Find Best Model", desc: "So sánh MAPE, MAE, RMSE." },
    { title: "Save Model", desc: "Chọn engine phù hợp nhất." },
    { title: "Generate Predictions", desc: "Sinh dự báo và vùng tin cậy." },
  ];

  return (
    <div className="pipeline">
      {steps.map((step, index) => (
        <div className="pipeline-step" key={step.title}>
          <div className="step-number">{index + 1}</div>
          <strong>{step.title}</strong>
          <p>{step.desc}</p>
        </div>
      ))}
    </div>
  );
}

function ModelBenchmark({ result }) {
  if (!result) return null;

  return (
    <div className="panel">
      <div className="card-heading compact">
        <div>
          <h2>Model Benchmark</h2>
          <p>So sánh mô hình trước khi chọn forecast engine.</p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th>MAPE</th>
            <th>MAE</th>
            <th>RMSE</th>
          </tr>
        </thead>
        <tbody>
          {result.modelComparison.map((row) => (
            <tr key={row.model} className={row.model === result.selectedModel ? "highlight-row" : ""}>
              <td>
                {row.model}
                {row.model === result.selectedModel && <span className="chip">Selected</span>}
              </td>
              <td>{(row.mape * 100).toFixed(2)}%</td>
              <td>{formatMoney(row.mae)}</td>
              <td>{formatMoney(row.rmse)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ForecastTable({ result }) {
  if (!result) return null;

  return (
    <div className="panel">
      <div className="card-heading compact">
        <div>
          <h2>Forecast Table</h2>
          <p>Bảng giá dự báo, cận dưới và cận trên theo từng kỳ.</p>
        </div>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Lower Band</th>
              <th>Forecast</th>
              <th>Upper Band</th>
            </tr>
          </thead>
          <tbody>
            {result.forecastData.map((row) => (
              <tr key={row.date}>
                <td>{row.date}</td>
                <td>{formatMoney(row.lower)}</td>
                <td>{formatMoney(row.forecast)}</td>
                <td>{formatMoney(row.upper)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function downloadForecastCSV(result) {
  if (!result) return;

  const rows = [
    ["symbol", "date", "lower", "forecast", "upper"],
    ...result.forecastData.map((row) => [
      result.symbol,
      row.date,
      row.lower,
      row.forecast,
      row.upper,
    ]),
  ];

  const csv = rows.map((row) => row.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${result.symbol}_forecast.csv`;
  link.click();

  URL.revokeObjectURL(url);
}

export default function App() {
  const today = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState("overview");
  const [stocks, setStocks] = useState(FALLBACK_STOCKS);
  const [symbol, setSymbol] = useState("VNM");
  const [startDate, setStartDate] = useState("2020-01-01");
  const [endDate, setEndDate] = useState(today);
  const [frequency, setFrequency] = useState("month");
  const [horizon, setHorizon] = useState(12);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/stocks`)
      .then((response) => response.json())
      .then((data) => {
        if (Array.isArray(data.stocks)) {
          setStocks(data.stocks);
        }
      })
      .catch(() => {
        setStocks(FALLBACK_STOCKS);
      });
  }, []);

  const selectedStock = useMemo(() => {
    return stocks.find((item) => item.symbol === symbol) || stocks[0];
  }, [stocks, symbol]);

  async function runForecast() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/forecast`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          symbol,
          startDate,
          endDate,
          frequency,
          horizon: Number(horizon),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Forecast request failed.");
      }

      setResult(data);
    } catch (err) {
      setError(err.message || "Unable to connect to forecast engine.");
    } finally {
      setLoading(false);
    }
  }

  function renderContent() {
    if (!result && activeTab !== "studio") {
      return <EmptyState onRun={runForecast} />;
    }

    if (activeTab === "overview") {
      return (
        <>
          {result && (
            <>
              <section className="asset-header">
                <div>
                  <p>Active Asset</p>
                  <h2>
                    {result.symbol} · {result.companyName}
                  </h2>
                  <span>
                    {result.sector} · {result.exchange} · {getFrequencyLabel(result.frequency)}
                  </span>
                </div>

                <div className="asset-actions">
                  <button onClick={() => downloadForecastCSV(result)}>Export CSV</button>
                </div>
              </section>

              <section className="metric-grid">
                <MetricCard label="Latest Price" value={formatMoney(result.latestPrice)} sub="Giá gần nhất" />
                <MetricCard label="Forecast Price" value={formatMoney(result.forecastPrice)} sub={`${result.horizon} periods ahead`} />
                <MetricCard label="Expected Move" value={formatPercent(result.expectedReturnPct)} sub={result.trendSignal} tone={getTone(result.trendSignal)} />
                <MetricCard label="Risk Level" value={result.riskLevel} sub={`Volatility ${formatPercent(result.volatilityPct)}`} tone={getTone(result.riskLevel)} />
                <MetricCard label="Confidence" value={`${result.confidenceScore}/100`} sub="Reliability score" />
                <MetricCard label="Selected Model" value={result.selectedModel} sub={`MAPE ${(result.metrics.mape * 100).toFixed(2)}%`} />
              </section>

              <section className="dashboard-layout">
                <PriceDashboardChart result={result} />

                <div className="right-stack">
                  <VolumeChart result={result} />

                  <div className="panel">
                    <h2>Market Snapshot</h2>
                    <div className="snapshot-grid">
                      <div>
                        <span>Symbol</span>
                        <strong>{result.symbol}</strong>
                      </div>
                      <div>
                        <span>Company</span>
                        <strong>{result.companyName}</strong>
                      </div>
                      <div>
                        <span>Sector</span>
                        <strong>{result.sector}</strong>
                      </div>
                      <div>
                        <span>Exchange</span>
                        <strong>{result.exchange}</strong>
                      </div>
                      <div>
                        <span>Trend</span>
                        <strong>{getTrendText(result.trendSignal)}</strong>
                      </div>
                      <div>
                        <span>Frequency</span>
                        <strong>{getFrequencyLabel(result.frequency)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="insight-row">
                <div className="panel">
                  <h2>Executive Summary</h2>
                  <p>{result.insights.summary}</p>
                </div>
                <div className="panel">
                  <h2>Risk Diagnosis</h2>
                  <p>{result.insights.diagnosis}</p>
                </div>
                <div className="panel">
                  <h2>Analyst View</h2>
                  <p>{result.insights.actionView}</p>
                </div>
              </section>
            </>
          )}
        </>
      );
    }

    if (activeTab === "studio") {
      return (
        <>
          <div className="studio-hero">
            <h2>Forecast Studio</h2>
            <p>
              Khu vực cấu hình dự báo: chọn mã cổ phiếu, khoảng thời gian, tần suất dữ liệu
              và số kỳ dự báo. Sau đó chạy forecast engine để sinh kết quả.
            </p>
          </div>

          <ControlPanel
            stocks={stocks}
            selectedStock={selectedStock}
            symbol={symbol}
            setSymbol={setSymbol}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            frequency={frequency}
            setFrequency={setFrequency}
            horizon={horizon}
            setHorizon={setHorizon}
            runForecast={runForecast}
            loading={loading}
          />

          {!result ? (
            <EmptyState onRun={runForecast} />
          ) : (
            <>
              <ForecastBarChart result={result} />
              <ForecastTable result={result} />
            </>
          )}
        </>
      );
    }

    if (activeTab === "analytics") {
      return (
        <>
          {!result ? (
            <EmptyState onRun={runForecast} />
          ) : (
            <>
              <section className="metric-grid">
                <MetricCard label="MAPE" value={`${(result.metrics.mape * 100).toFixed(2)}%`} sub="Mean Absolute Percentage Error" />
                <MetricCard label="MAE" value={formatMoney(result.metrics.mae)} sub="Mean Absolute Error" />
                <MetricCard label="RMSE" value={formatMoney(result.metrics.rmse)} sub="Root Mean Squared Error" />
                <MetricCard label="Period Return" value={formatPercent(result.periodReturnPct)} sub="Historical window return" />
                <MetricCard label="Volatility" value={formatPercent(result.volatilityPct)} sub="Observed fluctuation" tone={getTone(result.riskLevel)} />
                <MetricCard label="Trend Strength" value={formatPercent(result.trendStrength)} sub="Directional intensity" />
              </section>

              <div className="panel">
                <h2>AutoML Forecasting Pipeline</h2>
                <p className="panel-description">
                  Quy trình mô phỏng tinh thần AutoML: nạp dữ liệu, tạo đặc trưng, chọn mô hình
                  tốt nhất, lưu mô hình và sinh dự báo.
                </p>
                <AutoMLPipeline />
              </div>

              <section className="two-column">
                <ModelBenchmark result={result} />
                <ForecastBarChart result={result} />
              </section>
            </>
          )}
        </>
      );
    }

    if (activeTab === "insights") {
      return (
        <>
          {!result ? (
            <EmptyState onRun={runForecast} />
          ) : (
            <>
              <section className="report-cover">
                <p>AI Generated Market Report</p>
                <h2>{result.symbol} Forecast Intelligence Brief</h2>
                <span>
                  {result.companyName} · {result.sector} · Generated from quantitative model outputs
                </span>
              </section>

              <section className="insight-row">
                <div className="panel narrative-card">
                  <h2>1. Price History</h2>
                  <p>
                    Dữ liệu lịch sử cho thấy {result.symbol} có biến động theo từng giai đoạn.
                    Đây là nền tảng để mô hình học quy luật chuỗi thời gian và không dự báo ngẫu nhiên.
                  </p>
                </div>

                <div className="panel narrative-card">
                  <h2>2. Forecast Result</h2>
                  <p>
                    Dự báo cuối kỳ đạt khoảng {formatMoney(result.forecastPrice)}, tương ứng mức
                    thay đổi kỳ vọng {formatPercent(result.expectedReturnPct)} so với giá gần nhất.
                  </p>
                </div>

                <div className="panel narrative-card">
                  <h2>3. Model Quality</h2>
                  <p>
                    MAPE hiện ở mức {(result.metrics.mape * 100).toFixed(2)}%, cho biết sai số
                    tương đối trung bình của mô hình trong giai đoạn kiểm định.
                  </p>
                </div>
              </section>

              <section className="two-column">
                <div className="panel">
                  <h2>Executive Summary</h2>
                  <p>{result.insights.summary}</p>

                  <h2>Risk Diagnosis</h2>
                  <p>{result.insights.diagnosis}</p>

                  <h2>Analyst View</h2>
                  <p>{result.insights.actionView}</p>
                </div>

                <ForecastTable result={result} />
              </section>
            </>
          )}
        </>
      );
    }

    return null;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">S</div>
          <div>
            <strong>StockAIWeb Pro</strong>
            <span>Forecast Intelligence Suite</span>
          </div>
        </div>

        <nav>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              className={activeTab === tab.key ? "active" : ""}
              onClick={() => setActiveTab(tab.key)}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-card">
          <span>API Status</span>
          <strong>Connected</strong>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Vietnam Equity Forecasting Platform</p>
            <h1>Market Forecast Dashboard</h1>
            <p className="page-subtitle">
              Biểu đồ tương tác, dashboard metric, mô hình dự báo và báo cáo phân tích cổ phiếu.
            </p>
          </div>

          <button className="run-button" onClick={runForecast} disabled={loading}>
            {loading ? "Running Engine..." : "Run Forecast"}
          </button>
        </header>

        {activeTab !== "studio" && (
          <ControlPanel
            stocks={stocks}
            selectedStock={selectedStock}
            symbol={symbol}
            setSymbol={setSymbol}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            frequency={frequency}
            setFrequency={setFrequency}
            horizon={horizon}
            setHorizon={setHorizon}
            runForecast={runForecast}
            loading={loading}
          />
        )}

        {error && <div className="error-banner">{error}</div>}

        {renderContent()}
      </main>
    </div>
  );
}