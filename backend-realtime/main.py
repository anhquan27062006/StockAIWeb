from datetime import datetime
from typing import Any, Dict, List, Optional
import math
import time

import numpy as np
import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from vnstock import Quote
except Exception:
    Quote = None


app = FastAPI(
    title="StockAIWeb Near Realtime API",
    description="Backend near-realtime cho StockAIWeb Pro.",
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE: Dict[str, Dict[str, Any]] = {}
CACHE_TTL_SECONDS = 600

STOCK_META = {
    "VNM": {
        "companyName": "Vinamilk",
        "sector": "Consumer Staples",
        "exchange": "HOSE",
    },
    "FPT": {
        "companyName": "FPT Corporation",
        "sector": "Information Technology",
        "exchange": "HOSE",
    },
    "HPG": {
        "companyName": "Hoa Phat Group",
        "sector": "Materials",
        "exchange": "HOSE",
    },
    "VCB": {
        "companyName": "Vietcombank",
        "sector": "Banking",
        "exchange": "HOSE",
    },
    "MWG": {
        "companyName": "Mobile World Investment",
        "sector": "Retail",
        "exchange": "HOSE",
    },
    "VIC": {
        "companyName": "Vingroup",
        "sector": "Real Estate",
        "exchange": "HOSE",
    },
    "SSI": {
        "companyName": "SSI Securities",
        "sector": "Financial Services",
        "exchange": "HOSE",
    },
    "BID": {
        "companyName": "BIDV",
        "sector": "Banking",
        "exchange": "HOSE",
    },
    "MSN": {
        "companyName": "Masan Group",
        "sector": "Consumer Staples",
        "exchange": "HOSE",
    },
    "PNJ": {
        "companyName": "Phu Nhuan Jewelry",
        "sector": "Retail",
        "exchange": "HOSE",
    },
}


class ForecastRequest(BaseModel):
    symbol: str = "VNM"
    startDate: str = "2024-01-01"
    endDate: Optional[str] = None
    frequency: str = "day"
    horizon: int = 12


def today_text() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def frequency_to_interval(frequency: str) -> str:
    if frequency == "hour":
        return "1H"
    if frequency == "week":
        return "1W"
    if frequency == "month":
        return "1M"
    return "1D"


def normalize_price_if_needed(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()

    if "close" not in df.columns:
        return df

    max_close = pd.to_numeric(df["close"], errors="coerce").max()

    if pd.notna(max_close) and max_close < 1000:
        for col in ["open", "high", "low", "close"]:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce") * 1000

    return df


def clean_history_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()

    if "time" in df.columns:
        df["date"] = pd.to_datetime(df["time"], errors="coerce")
    elif "tradingDate" in df.columns:
        df["date"] = pd.to_datetime(df["tradingDate"], errors="coerce")
    elif "date" in df.columns:
        df["date"] = pd.to_datetime(df["date"], errors="coerce")
    else:
        raise ValueError("Khong tim thay cot thoi gian trong du lieu.")

    for col in ["open", "high", "low", "close"]:
        if col not in df.columns:
            raise ValueError(f"Thieu cot {col}")

    if "volume" not in df.columns:
        df["volume"] = 0

    df = normalize_price_if_needed(df)

    for col in ["open", "high", "low", "close", "volume"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df = df.dropna(subset=["date", "open", "high", "low", "close"])
    df = df.sort_values("date")
    df = df.drop_duplicates(subset=["date"], keep="last")

    if df.empty:
        raise ValueError("Du lieu rong sau khi xu ly.")

    return df[["date", "open", "high", "low", "close", "volume"]]


def fallback_demo_data(symbol: str, start_date: str, end_date: str, frequency: str) -> pd.DataFrame:
    start = pd.to_datetime(start_date)
    end = pd.to_datetime(end_date)

    if frequency == "hour":
        dates = pd.date_range(end=end, periods=160, freq="h")
    elif frequency == "week":
        dates = pd.date_range(start=start, end=end, freq="W")
    elif frequency == "month":
        dates = pd.date_range(start=start, end=end, freq="MS")
    else:
        dates = pd.date_range(start=start, end=end, freq="B")

    if len(dates) < 50:
        dates = pd.date_range(end=end, periods=90, freq="B")

    base_prices = {
        "VNM": 68000,
        "FPT": 105000,
        "HPG": 28500,
        "VCB": 90000,
        "MWG": 52000,
        "VIC": 45000,
        "SSI": 36000,
        "BID": 48000,
        "MSN": 76000,
        "PNJ": 95000,
    }

    base = base_prices.get(symbol, 50000)

    rows = []

    for i, date in enumerate(dates):
        trend = i * 35
        wave = math.sin(i / 7) * base * 0.04
        noise = math.cos(i / 3) * base * 0.012
        close = max(1000, base + trend + wave + noise)
        open_price = close * (1 + math.sin(i) * 0.006)
        high = max(open_price, close) * 1.012
        low = min(open_price, close) * 0.988
        volume = 900000 + abs(math.sin(i / 4)) * 700000

        rows.append(
            {
                "date": date,
                "open": round(open_price),
                "high": round(high),
                "low": round(low),
                "close": round(close),
                "volume": round(volume),
            }
        )

    return pd.DataFrame(rows)


def fetch_market_data(symbol: str, start_date: str, end_date: str, frequency: str):
    clean_symbol = symbol.upper().strip()
    interval = frequency_to_interval(frequency)
    cache_key = f"{clean_symbol}:{start_date}:{end_date}:{interval}"

    cached = CACHE.get(cache_key)
    if cached and time.time() - cached["created_at"] < CACHE_TTL_SECONDS:
        return cached["data"].copy(), "VNStock cache"

    if Quote is not None:
        for source in ["KBS", "VCI"]:
            try:
                quote = Quote(symbol=clean_symbol, source=source)
                raw_df = quote.history(start=start_date, end=end_date, interval=interval)
                df = clean_history_dataframe(raw_df)

                CACHE[cache_key] = {
                    "created_at": time.time(),
                    "data": df.copy(),
                }

                return df, f"VNStock {source} {interval}"
            except Exception:
                pass

    df = fallback_demo_data(clean_symbol, start_date, end_date, frequency)
    return df, "Fallback demo data"


def to_frontend_history(df: pd.DataFrame, frequency: str) -> List[Dict[str, Any]]:
    rows = []

    for _, row in df.iterrows():
        date_value = pd.to_datetime(row["date"])

        if frequency == "hour":
            date_text = date_value.strftime("%Y-%m-%d %H:%M")
        else:
            date_text = date_value.strftime("%Y-%m-%d")

        rows.append(
            {
                "date": date_text,
                "open": int(round(row["open"])),
                "high": int(round(row["high"])),
                "low": int(round(row["low"])),
                "close": int(round(row["close"])),
                "volume": int(round(row["volume"])),
            }
        )

    return rows


def moving_average_forecast(closes: np.ndarray, horizon: int) -> np.ndarray:
    window = min(8, len(closes))
    avg = np.mean(closes[-window:])
    return np.array([avg for _ in range(horizon)])


def linear_trend_forecast(closes: np.ndarray, horizon: int) -> np.ndarray:
    x = np.arange(len(closes))
    coef = np.polyfit(x, closes, 1)
    future_x = np.arange(len(closes), len(closes) + horizon)
    return coef[0] * future_x + coef[1]


def momentum_forecast(closes: np.ndarray, horizon: int) -> np.ndarray:
    if len(closes) < 3:
        return np.array([closes[-1] for _ in range(horizon)])

    recent = closes[-12:] if len(closes) >= 12 else closes
    returns = np.diff(recent) / recent[:-1]
    avg_return = np.clip(np.mean(returns), -0.025, 0.025)

    forecasts = []
    current = closes[-1]

    for _ in range(horizon):
        current = current * (1 + avg_return)
        forecasts.append(current)

    return np.array(forecasts)


def ensemble_forecast(closes: np.ndarray, horizon: int) -> np.ndarray:
    ma = moving_average_forecast(closes, horizon)
    lt = linear_trend_forecast(closes, horizon)
    mo = momentum_forecast(closes, horizon)
    return ma * 0.25 + lt * 0.4 + mo * 0.35


def mape(actual: np.ndarray, pred: np.ndarray) -> float:
    safe_actual = np.where(actual == 0, 1, actual)
    return float(np.mean(np.abs((actual - pred) / safe_actual)))


def mae(actual: np.ndarray, pred: np.ndarray) -> float:
    return float(np.mean(np.abs(actual - pred)))


def rmse(actual: np.ndarray, pred: np.ndarray) -> float:
    return float(np.sqrt(np.mean((actual - pred) ** 2)))


def evaluate_models(df: pd.DataFrame):
    closes = df["close"].to_numpy(dtype=float)

    test_size = min(18, max(6, int(len(closes) * 0.2)))

    if len(closes) <= test_size + 8:
        test_size = max(3, min(6, len(closes) // 3))

    train = closes[:-test_size]
    test = closes[-test_size:]

    model_map = {
        "Moving Average": moving_average_forecast,
        "Linear Trend": linear_trend_forecast,
        "Momentum Model": momentum_forecast,
        "Adaptive Ensemble": ensemble_forecast,
    }

    results = []

    for name, fn in model_map.items():
        pred = fn(train, len(test))

        model_mape = mape(test, pred)
        model_mae = mae(test, pred)
        model_rmse = rmse(test, pred)

        forecast_range = float(np.max(pred) - np.min(pred))
        latest_train_price = float(train[-1]) if len(train) else 1
        range_ratio = forecast_range / latest_train_price if latest_train_price else 0

        flatness_penalty = 0
        if range_ratio < 0.002:
            flatness_penalty = 0.006

        results.append(
            {
                "model": name,
                "mape": round(model_mape + flatness_penalty, 4),
                "mae": round(model_mae),
                "rmse": round(model_rmse),
                "rawMape": round(model_mape, 4),
                "rangeRatio": round(range_ratio, 5),
            }
        )

    results.sort(key=lambda item: item["mape"])
    best = results[0]

    return best["model"], best, results


def add_period(date: pd.Timestamp, frequency: str, step: int) -> pd.Timestamp:
    if frequency == "hour":
        return date + pd.Timedelta(hours=step)
    if frequency == "week":
        return date + pd.Timedelta(weeks=step)
    if frequency == "month":
        return date + pd.DateOffset(months=step)
    return date + pd.offsets.BDay(step)


def build_forecast_rows(df, frequency, horizon, selected_model, metrics):
    closes = df["close"].to_numpy(dtype=float)

    if selected_model == "Moving Average":
        forecast = moving_average_forecast(closes, horizon)
    elif selected_model == "Linear Trend":
        forecast = linear_trend_forecast(closes, horizon)
    elif selected_model == "Momentum Model":
        forecast = momentum_forecast(closes, horizon)
    else:
        forecast = ensemble_forecast(closes, horizon)

    latest_price = float(closes[-1])
    forecast_range = float(np.max(forecast) - np.min(forecast))
    range_ratio = forecast_range / latest_price if latest_price else 0

    if range_ratio < 0.003:
        forecast = ensemble_forecast(closes, horizon)
        forecast_range = float(np.max(forecast) - np.min(forecast))
        range_ratio = forecast_range / latest_price if latest_price else 0

    if range_ratio < 0.003:
        recent_window = closes[-12:] if len(closes) >= 12 else closes
        recent_returns = (
            np.diff(recent_window) / recent_window[:-1]
            if len(recent_window) > 1
            else np.array([0])
        )

        avg_return = float(np.mean(recent_returns)) if len(recent_returns) else 0
        avg_return = float(np.clip(avg_return, -0.012, 0.012))

        if abs(avg_return) < 0.001:
            x = np.arange(len(closes))
            slope = np.polyfit(x, closes, 1)[0] if len(closes) > 2 else 0
            avg_return = float(np.clip(slope / latest_price, -0.006, 0.006))

        if abs(avg_return) < 0.0005:
            returns = np.diff(closes) / closes[:-1] if len(closes) > 1 else np.array([0])
            volatility = float(np.std(returns)) if len(returns) else 0.004
            avg_return = max(0.0015, min(volatility * 0.35, 0.006))

        forecast_values = []
        current = latest_price

        for step in range(horizon):
            seasonal_adjustment = math.sin((step + 1) / 2.5) * 0.0018
            current = current * (1 + avg_return + seasonal_adjustment)
            forecast_values.append(current)

        forecast = np.array(forecast_values)

    last_date = pd.to_datetime(df["date"].iloc[-1])
    band_base = max(metrics["mape"], 0.025)

    rows = []

    for index, value in enumerate(forecast):
        next_date = add_period(last_date, frequency, index + 1)
        band = band_base * (1 + index / max(1, horizon)) * 1.2
        safe_value = max(1000, float(value))

        if frequency == "hour":
            date_text = next_date.strftime("%Y-%m-%d %H:%M")
        else:
            date_text = next_date.strftime("%Y-%m-%d")

        rows.append(
            {
                "date": date_text,
                "forecast": int(round(safe_value)),
                "lower": int(round(safe_value * (1 - band))),
                "upper": int(round(safe_value * (1 + band))),
            }
        )

    return rows


def calculate_analytics(df, forecast_rows, metrics):
    closes = df["close"].to_numpy(dtype=float)
    latest_price = float(closes[-1])
    first_price = float(closes[0])
    forecast_price = float(forecast_rows[-1]["forecast"])

    expected_return_pct = ((forecast_price - latest_price) / latest_price) * 100
    period_return_pct = ((latest_price - first_price) / first_price) * 100

    returns = np.diff(closes) / closes[:-1]
    volatility_pct = float(np.std(returns) * 100) if len(returns) else 0.0

    trend_signal = "Neutral"
    if expected_return_pct > 3:
        trend_signal = "Bullish"
    elif expected_return_pct < -3:
        trend_signal = "Bearish"

    risk_level = "Low"
    if volatility_pct > 2.2:
        risk_level = "Medium"
    if volatility_pct > 3.8:
        risk_level = "High"

    confidence_score = int(np.clip(92 - metrics["mape"] * 100 - volatility_pct * 5, 45, 94))
    trend_strength = float(np.clip(abs(period_return_pct) / 2, 0, 100))

    return {
        "latestPrice": int(round(latest_price)),
        "forecastPrice": int(round(forecast_price)),
        "expectedReturnPct": round(expected_return_pct, 2),
        "periodReturnPct": round(period_return_pct, 2),
        "volatilityPct": round(volatility_pct, 2),
        "trendStrength": round(trend_strength, 2),
        "trendSignal": trend_signal,
        "riskLevel": risk_level,
        "confidenceScore": confidence_score,
    }


def make_insights(symbol, company, analytics, selected_model):
    trend_text = {
        "Bullish": "xu hướng tích cực",
        "Bearish": "áp lực giảm",
        "Neutral": "trạng thái cân bằng",
    }.get(analytics["trendSignal"], "trạng thái cân bằng")

    return {
        "summary": (
            f"{symbol} - {company} đang thể hiện {trend_text} trong vùng dữ liệu mới nhất. "
            f"Mô hình {selected_model} dự báo mức thay đổi kỳ vọng khoảng "
            f"{analytics['expectedReturnPct']}% ở cuối kỳ."
        ),
        "diagnosis": (
            f"Mức rủi ro hiện được phân loại là {analytics['riskLevel']}. "
            f"Độ biến động quan sát được là {analytics['volatilityPct']}%, "
            f"Confidence Score đạt {analytics['confidenceScore']}/100."
        ),
        "actionView": (
            f"Theo dõi vùng giá dự báo cuối kỳ quanh "
            f"{analytics['forecastPrice']:,} đ. Kết quả là phân tích định lượng, "
            f"không cấu thành khuyến nghị mua bán."
        ),
    }


@app.get("/")
def root():
    return {
        "message": "StockAIWeb Near Realtime API is running",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "StockAIWeb Near Realtime API",
        "cacheTtlSeconds": CACHE_TTL_SECONDS,
        "time": datetime.now().isoformat(),
    }


@app.get("/api/stocks")
def get_stocks():
    return {
        "stocks": [
            {
                "symbol": symbol,
                "name": meta["companyName"],
                "sector": meta["sector"],
                "exchange": meta["exchange"],
            }
            for symbol, meta in STOCK_META.items()
        ]
    }


@app.post("/api/forecast")
def forecast(payload: ForecastRequest):
    symbol = payload.symbol.upper().strip()
    frequency = payload.frequency if payload.frequency in ["hour", "day", "week", "month"] else "day"

    end_date = payload.endDate or today_text()

    try:
        end_dt = datetime.strptime(end_date, "%Y-%m-%d")
        if end_dt.date() > datetime.now().date():
            end_date = today_text()
    except Exception:
        end_date = today_text()

    start_date = payload.startDate or "2024-01-01"
    horizon = max(1, min(int(payload.horizon or 12), 180))

    df, data_source = fetch_market_data(symbol, start_date, end_date, frequency)

    selected_model, metrics, model_comparison = evaluate_models(df)
    forecast_rows = build_forecast_rows(df, frequency, horizon, selected_model, metrics)
    analytics = calculate_analytics(df, forecast_rows, metrics)

    meta = STOCK_META.get(
        symbol,
        {
            "companyName": symbol,
            "sector": "Unknown",
            "exchange": "Vietnam Market",
        },
    )

    return {
        "symbol": symbol,
        "companyName": meta["companyName"],
        "sector": meta["sector"],
        "exchange": meta["exchange"],
        "frequency": frequency,
        "horizon": horizon,
        "source": data_source,
        "selectedModel": selected_model,
        "metrics": metrics,
        "modelComparison": model_comparison,
        "latestPrice": analytics["latestPrice"],
        "forecastPrice": analytics["forecastPrice"],
        "expectedReturnPct": analytics["expectedReturnPct"],
        "periodReturnPct": analytics["periodReturnPct"],
        "volatilityPct": analytics["volatilityPct"],
        "trendStrength": analytics["trendStrength"],
        "trendSignal": analytics["trendSignal"],
        "riskLevel": analytics["riskLevel"],
        "confidenceScore": analytics["confidenceScore"],
        "insights": make_insights(symbol, meta["companyName"], analytics, selected_model),
        "historicalData": to_frontend_history(df, frequency),
        "forecastData": forecast_rows,
        "dataFreshness": {
            "type": "near-realtime",
            "dataSource": data_source,
            "lastHistoricalPoint": to_frontend_history(df.tail(1), frequency)[0]["date"],
            "generatedAt": datetime.now().isoformat(),
            "cacheTtlSeconds": CACHE_TTL_SECONDS,
        },
    }