from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd


REQUIRED_COLUMNS = {
    "user_id",
    "item_id",
    "rating",
    "price",
    "prep_time",
    "category",
}
OPTIONAL_COLUMNS = {"nutrition_score", "name"}


@dataclass
class HybridRecommender:
    items: pd.DataFrame
    user_ratings: dict[str, dict[str, float]]
    item_scores: dict[str, float]

    @classmethod
    def train(cls, dataset: pd.DataFrame) -> "HybridRecommender":
        missing_columns = REQUIRED_COLUMNS - set(dataset.columns)
        if missing_columns:
            missing = ", ".join(sorted(missing_columns))
            raise ValueError(f"Dataset is missing required columns: {missing}")

        frame = dataset.copy()
        frame["user_id"] = frame["user_id"].astype(str)
        frame["item_id"] = frame["item_id"].astype(str)
        frame["rating"] = pd.to_numeric(frame["rating"], errors="raise")
        frame["price"] = pd.to_numeric(frame["price"], errors="raise")
        frame["prep_time"] = pd.to_numeric(frame["prep_time"], errors="raise")
        if "nutrition_score" not in frame:
            frame["nutrition_score"] = 0.5
        frame["nutrition_score"] = pd.to_numeric(frame["nutrition_score"], errors="raise")

        if frame.empty:
            raise ValueError("Dataset must contain at least one rating row")
        if ((frame["rating"] < 1) | (frame["rating"] > 5)).any():
            raise ValueError("rating values must be between 1 and 5")
        if (frame[["price", "prep_time"]] < 0).any().any():
            raise ValueError("price and prep_time cannot be negative")

        item_columns = [
            "item_id",
            "price",
            "prep_time",
            "category",
            "nutrition_score",
        ]
        if "name" in frame.columns:
            item_columns.insert(1, "name")
        items = frame[item_columns].drop_duplicates("item_id").reset_index(drop=True)
        user_ratings = {
            str(user_id): group.set_index("item_id")["rating"].to_dict()
            for user_id, group in frame.groupby("user_id")
        }
        item_scores = frame.groupby("item_id")["rating"].mean().to_dict()
        return cls(items, user_ratings, item_scores)

    def recommend(
        self,
        user_id: str,
        break_minutes: int,
        budget: float | None,
        nutrition_goal: str | None,
        limit: int,
    ) -> list[dict[str, Any]]:
        ratings = self.user_ratings.get(str(user_id), {})
        candidates = self.items[self.items["prep_time"] <= break_minutes].copy()
        if budget is not None:
            candidates = candidates[candidates["price"] <= budget]

        if candidates.empty:
            return []

        def score(item: pd.Series) -> float:
            popularity = float(self.item_scores.get(item["item_id"], 3.0)) / 5
            known_rating = ratings.get(item["item_id"], popularity * 5) / 5
            time_fit = max(0.0, 1 - (float(item["prep_time"]) / max(break_minutes, 1)))
            budget_fit = 1.0 if budget is None else max(0.0, 1 - float(item["price"]) / max(budget, 1))
            nutrition_fit = self._nutrition_fit(item, nutrition_goal)
            return (0.45 * known_rating) + (0.25 * popularity) + (0.15 * time_fit) + (0.1 * budget_fit) + (0.05 * nutrition_fit)

        candidates["score"] = candidates.apply(score, axis=1)
        candidates = candidates.sort_values(["score", "item_id"], ascending=[False, True]).head(limit)
        return [
            {
                **row.drop("score").to_dict(),
                "score": round(float(row["score"]), 4),
            }
            for _, row in candidates.iterrows()
        ]

    @staticmethod
    def _nutrition_fit(item: pd.Series, nutrition_goal: str | None) -> float:
        if not nutrition_goal:
            return 0.5
        nutrition_score = float(item["nutrition_score"])
        if nutrition_goal == "high":
            return nutrition_score
        if nutrition_goal == "low":
            return 1 - nutrition_score
        return 0.5

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, path)

    @classmethod
    def load(cls, path: Path) -> "HybridRecommender":
        model = joblib.load(path)
        if not isinstance(model, cls):
            raise TypeError("Saved file does not contain a HybridRecommender")
        return model
