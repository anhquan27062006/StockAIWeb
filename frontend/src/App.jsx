import { useState } from "react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function App() {
  const [symbol, setSymbol] = useState("VNM");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function formatMoney(value) {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
  }

  async function runForecast() {
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/api/forecast`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          symbol: symbol,
          startDate: "2020-01-01",
          endDate: "2026-03-25",
          frequency: "month",
          horizon: 12,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Không gọi được API dự báo");
      }

      setResult(data);
    } catch (err) {
      setError(
        err.message || "Có lỗi xảy ra. Hãy kiểm tra backend có đang chạy không."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <header className="hero">
        <div className="badge">Fintech Forecast Assistant</div>
        <h1>StockAIWeb</h1>
        <p>Website demo dự báo giá cổ phiếu phục vụ báo cáo cuối kỳ.</p>
      </header>

      <main className="layout">
        <section className="card left-card">
          <h2>Thiết lập dự báo</h2>

          <label>Mã cổ phiếu</label>
          <input
            value={symbol}
            onChange={(event) => setSymbol(event.target.value.toUpperCase())}
            placeholder="VNM, FPT, HPG..."
          />

          <button onClick={runForecast} disabled={loading}>
            {loading ? "Đang chạy..." : "Quét dữ liệu & dự báo"}
          </button>

          {error && <div className="error-box">{error}</div>}
        </section>

        <section className="card right-card">
          {!result ? (
            <div>
              <h2>Sẵn sàng chạy dự báo</h2>
              <p>Bấm nút bên trái để gọi backend và hiển thị kết quả.</p>
            </div>
          ) : (
            <div>
              <h2>Kết quả dự báo</h2>

              <div className="metric-grid">
                <div className="metric-box">
                  <span>Mã cổ phiếu</span>
                  <strong>{result.symbol}</strong>
                </div>

                <div className="metric-box">
                  <span>Nguồn dữ liệu</span>
                  <strong>{result.source}</strong>
                </div>

                <div className="metric-box">
                  <span>Mô hình</span>
                  <strong>{result.selectedModel}</strong>
                </div>

                <div className="metric-box">
                  <span>MAPE</span>
                  <strong>{(result.metrics.mape * 100).toFixed(2)}%</strong>
                </div>

                <div className="metric-box">
                  <span>MAE</span>
                  <strong>{formatMoney(result.metrics.mae)}</strong>
                </div>

                <div className="metric-box">
                  <span>RMSE</span>
                  <strong>{formatMoney(result.metrics.rmse)}</strong>
                </div>
              </div>

              <div className="summary-box">
                <h3>Nhận xét tự động</h3>
                <p>{result.summary}</p>
              </div>

              <h3>Bảng dự báo 12 kỳ tiếp theo</h3>

              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Giá dự báo</th>
                  </tr>
                </thead>
                <tbody>
                  {result.forecastData.map((row) => (
                    <tr key={row.date}>
                      <td>{row.date}</td>
                      <td>{formatMoney(row.forecast)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        Kết quả chỉ phục vụ mục đích học tập, không phải khuyến nghị đầu tư.
      </footer>
    </div>
  );
}