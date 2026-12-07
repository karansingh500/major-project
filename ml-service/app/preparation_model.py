from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline


REQUIRED_COLUMNS = {
    "item_id",
    "category",
    "historical_prep_time",
    "kitchen_load",
    "hour",
}
TARGET_COLUMN = "actual_prep_time"
NUMERIC_COLUMNS = ["historical_prep_time", "kitchen_load", "hour"]
CATEGORICAL_COLUMNS = ["item_id", "category"]


@dataclass
class PreparationTimePredictor:
    pipeline: Pipeline

    @classmethod
    def train(cls, dataset: pd.DataFrame) -> "PreparationTimePredictor":
        missing_columns = (REQUIRED_COLUMNS | {TARGET_COLUMN}) - set(dataset.columns)
        if missing_columns:
            missing = ", ".join(sorted(missing_columns))
            raise ValueError(f"Dataset is missing required columns: {missing}")

        frame = dataset.copy()
        for column in NUMERIC_COLUMNS + [TARGET_COLUMN]:
            frame[column] = pd.to_numeric(frame[column], errors="raise")

        if frame.empty:
            raise ValueError("Dataset must contain at least one preparation-time row")
        if (frame[NUMERIC_COLUMNS + [TARGET_COLUMN]] < 0).any().any():
            raise ValueError("Preparation times, kitchen load, and hour cannot be negative")
        if (frame["hour"] > 23).any():
            raise ValueError("hour must be between 0 and 23")
        if (frame["kitchen_load"] > 1).any():
            raise ValueError("kitchen_load must be between 0 and 1")

        transformer = ColumnTransformer(
            transformers=[
                ("numeric", "passthrough", NUMERIC_COLUMNS),
                ("category", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_COLUMNS),
            ],
        )
        pipeline = Pipeline(
            [
                ("features", transformer),
                ("regressor", RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1)),
            ],
        )
        pipeline.fit(frame[NUMERIC_COLUMNS + CATEGORICAL_COLUMNS], frame[TARGET_COLUMN])
        return cls(pipeline)

    def predict(self, item_id: str, category: str, historical_prep_time: float, kitchen_load: float, hour: int) -> float:
        if not 0 <= kitchen_load <= 1:
            raise ValueError("kitchen_load must be between 0 and 1")
        if not 0 <= hour <= 23:
            raise ValueError("hour must be between 0 and 23")

        features = pd.DataFrame(
            [{
                "item_id": item_id,
                "category": category,
                "historical_prep_time": historical_prep_time,
                "kitchen_load": kitchen_load,
                "hour": hour,
            }],
        )
        return round(max(0.0, float(self.pipeline.predict(features)[0])), 2)

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, path)

    @classmethod
    def load(cls, path: Path) -> "PreparationTimePredictor":
        model: Any = joblib.load(path)
        if not isinstance(model, cls):
            raise TypeError("Saved file does not contain a PreparationTimePredictor")
        return model
