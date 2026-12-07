from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


@dataclass
class DemandForecaster:
    pipeline: Pipeline

    @classmethod
    def train(cls, dataset: pd.DataFrame) -> "DemandForecaster":
        required = {"item_id", "hour", "demand"}
        missing = required - set(dataset.columns)
        if missing:
            raise ValueError(f"Dataset is missing required columns: {', '.join(sorted(missing))}")

        frame = dataset.copy()
        frame["item_id"] = frame["item_id"].astype(str)
        frame["hour"] = pd.to_numeric(frame["hour"], errors="raise")
        frame["demand"] = pd.to_numeric(frame["demand"], errors="raise")
        frame["day_of_week"] = (
            pd.to_numeric(frame["day_of_week"], errors="raise")
            if "day_of_week" in frame
            else 0
        )

        if frame.empty:
            raise ValueError("Dataset must contain at least one demand row")
        if (frame[["hour", "demand"]] < 0).any().any():
            raise ValueError("Hour and demand cannot be negative")
        if (frame["hour"] > 23).any():
            raise ValueError("Hour must be between 0 and 23")

        features = ["item_id", "hour", "day_of_week"]
        transformer = ColumnTransformer([
            ("item", OneHotEncoder(handle_unknown="ignore"), ["item_id"]),
            ("numeric", "passthrough", ["hour", "day_of_week"]),
        ])
        pipeline = Pipeline([
            ("features", transformer),
            ("regressor", RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1)),
        ])
        pipeline.fit(frame[features], frame["demand"])
        return cls(pipeline)

    def predict(self, item_id: str, hour: int, day_of_week: int = 0) -> float:
        if not 0 <= hour <= 23:
            raise ValueError("Hour must be between 0 and 23")
        if not 0 <= day_of_week <= 6:
            raise ValueError("Day of week must be between 0 and 6")
        frame = pd.DataFrame([{
            "item_id": str(item_id),
            "hour": hour,
            "day_of_week": day_of_week,
        }])
        return round(max(0.0, float(self.pipeline.predict(frame)[0])), 2)

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, path)

    @classmethod
    def load(cls, path: Path) -> "DemandForecaster":
        model: Any = joblib.load(path)
        if not isinstance(model, cls):
            raise TypeError("Saved file does not contain a DemandForecaster")
        return model
