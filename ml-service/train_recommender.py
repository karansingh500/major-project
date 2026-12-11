from __future__ import annotations

from pathlib import Path

import pandas as pd

from app.model import HybridRecommender


DATA_DIR = Path(__file__).parent / "data"
MODEL_PATH = Path(__file__).parent / "artifacts" / "recommender.joblib"
NEW_MENU_NAMES = {
    "indian-001": "Paneer Tikka Wrap",
    "indian-002": "Masala Maggi Bowl",
    "indian-003": "South Indian Thali",
    "indian-004": "Cold Coffee",
    "indian-005": "Veggie Buddha Bowl",
    "indian-006": "Fresh Lime Soda",
}


def load_training_data() -> pd.DataFrame:
    old_ratings = pd.read_csv(DATA_DIR / "indian_food_demo_training.csv")
    new_ratings = pd.read_csv(DATA_DIR / "expanded_food_recommendation_dataset_300.csv")
    catalog = pd.read_csv(DATA_DIR / "indian_food_demo_menu.csv")

    old_names = catalog.set_index("item_id")["name"]
    old_ratings["name"] = old_ratings["item_id"].map(old_names)
    if old_ratings["name"].isna().any():
        raise ValueError("The original training data has item IDs missing from its menu catalog")

    new_ratings["name"] = new_ratings["item_id"].map(NEW_MENU_NAMES)
    if new_ratings["name"].isna().any():
        raise ValueError("The added dataset contains item IDs without a sample menu name")

    new_ratings["item_id"] = "campusbite-" + new_ratings["item_id"].astype(str)
    return pd.concat([old_ratings, new_ratings], ignore_index=True)


def train_recommender() -> tuple[int, int]:
    dataset = load_training_data()
    model = HybridRecommender.train(dataset)
    model.save(MODEL_PATH)
    return len(dataset), len(model.items)


if __name__ == "__main__":
    row_count, item_count = train_recommender()
    print(f"Trained recommender with {row_count} ratings across {item_count} items.")
