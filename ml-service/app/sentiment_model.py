from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


@dataclass
class SentimentAnalyzer:
    pipeline: Pipeline

    @classmethod
    def train(cls, dataset: pd.DataFrame) -> "SentimentAnalyzer":
        missing = {"text", "sentiment"} - set(dataset.columns)
        if missing:
            raise ValueError(f"Dataset is missing required columns: {', '.join(sorted(missing))}")
        frame = dataset.copy()
        frame["text"] = frame["text"].fillna("").astype(str)
        frame["sentiment"] = frame["sentiment"].fillna("").astype(str).str.lower()
        allowed = {"negative", "neutral", "positive"}
        if not set(frame["sentiment"]).issubset(allowed):
            raise ValueError("Sentiment values must be negative, neutral, or positive")
        if frame.empty or (frame["text"].str.strip() == "").any():
            raise ValueError("Dataset must contain non-empty feedback text")

        pipeline = Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=1)),
            ("classifier", LogisticRegression(max_iter=500)),
        ])
        pipeline.fit(frame["text"], frame["sentiment"])
        return cls(pipeline)

    def analyze(self, text: str) -> dict[str, object]:
        label = str(self.pipeline.predict([text])[0])
        probabilities = self.pipeline.predict_proba([text])[0]
        score = round(float(max(probabilities)), 4)
        return {"sentiment": label, "confidence": score}

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, path)

    @classmethod
    def load(cls, path: Path) -> "SentimentAnalyzer":
        model: Any = joblib.load(path)
        if not isinstance(model, cls):
            raise TypeError("Saved file does not contain a SentimentAnalyzer")
        return model
