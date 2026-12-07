from __future__ import annotations

from pathlib import Path

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware

from .model import HybridRecommender
from .preparation_model import PreparationTimePredictor
from .demand_model import DemandForecaster
from .sentiment_model import SentimentAnalyzer


MODEL_PATH = Path(__file__).parent.parent / "artifacts" / "recommender.joblib"
PREPARATION_MODEL_PATH = Path(__file__).parent.parent / "artifacts" / "preparation-time.joblib"
DEMAND_MODEL_PATH = Path(__file__).parent.parent / "artifacts" / "demand.joblib"
SENTIMENT_MODEL_PATH = Path(__file__).parent.parent / "artifacts" / "sentiment.joblib"
app = FastAPI(title="Cafeteria ML Service", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RecommendationRequest(BaseModel):
    user_id: str = Field(min_length=1)
    break_minutes: int = Field(gt=0, le=240)
    budget: float | None = Field(default=None, gt=0)
    nutrition_goal: str | None = Field(default=None, pattern="^(high|low|balanced)$")
    limit: int = Field(default=5, gt=0, le=20)


@app.get("/health")
def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "recommendation_model_ready": MODEL_PATH.exists(),
        "preparation_model_ready": PREPARATION_MODEL_PATH.exists(),
        "demand_model_ready": DEMAND_MODEL_PATH.exists(),
        "sentiment_model_ready": SENTIMENT_MODEL_PATH.exists(),
    }


@app.post("/train")
async def train(dataset: UploadFile = File(...)) -> dict[str, object]:
    if not dataset.filename or not dataset.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv dataset")

    try:
        frame = pd.read_csv(dataset.file)
        model = HybridRecommender.train(frame)
        model.save(MODEL_PATH)
    except (ValueError, pd.errors.ParserError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    return {
        "message": "Model trained successfully",
        "rows": len(frame),
        "items": len(model.items),
        "model_path": str(MODEL_PATH),
    }


@app.post("/recommend")
def recommend(request: RecommendationRequest) -> dict[str, object]:
    if not MODEL_PATH.exists():
        raise HTTPException(status_code=503, detail="Train the recommendation model before requesting recommendations")

    try:
        model = HybridRecommender.load(MODEL_PATH)
        recommendations = model.recommend(
            user_id=request.user_id,
            break_minutes=request.break_minutes,
            budget=request.budget,
            nutrition_goal=request.nutrition_goal,
            limit=request.limit,
        )
    except (OSError, TypeError, ValueError) as error:
        raise HTTPException(status_code=500, detail=f"Could not load recommendation model: {error}") from error

    return {"recommendations": recommendations}


@app.post("/train/preparation-time")
async def train_preparation_time(dataset: UploadFile = File(...)) -> dict[str, object]:
    if not dataset.filename or not dataset.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv dataset")

    try:
        frame = pd.read_csv(dataset.file)
        model = PreparationTimePredictor.train(frame)
        model.save(PREPARATION_MODEL_PATH)
    except (ValueError, pd.errors.ParserError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    return {
        "message": "Preparation-time model trained successfully",
        "rows": len(frame),
        "model_path": str(PREPARATION_MODEL_PATH),
    }


class PreparationTimeRequest(BaseModel):
    item_id: str = Field(min_length=1)
    category: str = Field(min_length=1)
    historical_prep_time: float = Field(ge=0)
    kitchen_load: float = Field(ge=0, le=1)
    hour: int = Field(ge=0, le=23)


@app.post("/predict/preparation-time")
def predict_preparation_time(request: PreparationTimeRequest) -> dict[str, float]:
    if not PREPARATION_MODEL_PATH.exists():
        raise HTTPException(status_code=503, detail="Train the preparation-time model before requesting predictions")

    try:
        model = PreparationTimePredictor.load(PREPARATION_MODEL_PATH)
        prediction = model.predict(**request.model_dump())
    except (OSError, TypeError, ValueError) as error:
        raise HTTPException(status_code=500, detail=f"Could not load preparation-time model: {error}") from error

    return {"predicted_prep_time": prediction}


@app.post("/train/demand")
async def train_demand(dataset: UploadFile = File(...)) -> dict[str, object]:
    if not dataset.filename or not dataset.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv dataset")

    try:
        frame = pd.read_csv(dataset.file)
        model = DemandForecaster.train(frame)
        model.save(DEMAND_MODEL_PATH)
    except (ValueError, pd.errors.ParserError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    return {
        "message": "Demand model trained successfully",
        "rows": len(frame),
        "model_path": str(DEMAND_MODEL_PATH),
    }


class DemandRequest(BaseModel):
    item_id: str = Field(min_length=1)
    hour: int = Field(ge=0, le=23)
    day_of_week: int = Field(default=0, ge=0, le=6)


@app.post("/predict/demand")
def predict_demand(request: DemandRequest) -> dict[str, float | str]:
    if not DEMAND_MODEL_PATH.exists():
        raise HTTPException(status_code=503, detail="Train the demand model before requesting forecasts")

    try:
        model = DemandForecaster.load(DEMAND_MODEL_PATH)
        prediction = model.predict(
            item_id=request.item_id,
            hour=request.hour,
            day_of_week=request.day_of_week,
        )
    except (OSError, TypeError, ValueError) as error:
        raise HTTPException(status_code=500, detail=f"Could not load demand model: {error}") from error

    return {
        "predicted_demand": prediction,
        "unit": "orders",
    }


@app.post("/train/sentiment")
async def train_sentiment(dataset: UploadFile = File(...)) -> dict[str, object]:
    if not dataset.filename or not dataset.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv dataset")

    try:
        frame = pd.read_csv(dataset.file)
        model = SentimentAnalyzer.train(frame)
        model.save(SENTIMENT_MODEL_PATH)
    except (ValueError, pd.errors.ParserError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    return {
        "message": "Sentiment model trained successfully",
        "rows": len(frame),
        "model_path": str(SENTIMENT_MODEL_PATH),
    }


class SentimentRequest(BaseModel):
    text: str = Field(min_length=2, max_length=2000)


@app.post("/analyze/sentiment")
def analyze_sentiment(request: SentimentRequest) -> dict[str, object]:
    text = request.text.strip()
    if SENTIMENT_MODEL_PATH.exists():
        try:
            model = SentimentAnalyzer.load(SENTIMENT_MODEL_PATH)
            return model.analyze(text)
        except (OSError, TypeError, ValueError) as error:
            raise HTTPException(status_code=500, detail=f"Could not load sentiment model: {error}") from error

    positive_words = {
        "amazing", "awesome", "delicious", "excellent", "fresh", "good",
        "great", "love", "liked", "nice", "perfect", "quick", "tasty",
    }
    negative_words = {
        "bad", "cold", "delay", "delayed", "disappointed", "dirty", "poor",
        "slow", "stale", "terrible", "wait", "waiting", "worst",
    }
    words = set(text.lower().replace(".", " ").replace(",", " ").split())
    positive = len(words & positive_words)
    negative = len(words & negative_words)
    if positive > negative:
        label, confidence = "positive", min(0.95, 0.55 + positive * 0.12)
    elif negative > positive:
        label, confidence = "negative", min(0.95, 0.55 + negative * 0.12)
    else:
        label, confidence = "neutral", 0.55
    return {"sentiment": label, "confidence": round(confidence, 4)}
