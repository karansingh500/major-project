# Cafeteria recommendation service

This service trains a local hybrid recommender from a CSV file. It does not call
an external AI API.

## Dataset columns

Required:

```text
user_id,item_id,rating,price,prep_time,category
```

Optional:

```text
nutrition_score
```

## Preparation-time model

Required training columns:

```text
item_id,category,historical_prep_time,kitchen_load,hour,actual_prep_time
```

Train and predict:

```bash
curl -X POST http://localhost:8000/train/preparation-time -F "dataset=@data\\prep_times.csv"
curl -X POST http://localhost:8000/predict/preparation-time ^
  -H "Content-Type: application/json" ^
  -d "{\"item_id\":\"wrap\",\"category\":\"Quick bites\",\"historical_prep_time\":8,\"kitchen_load\":0.6,\"hour\":12}"
```

Each row represents one student's rating for a menu item. `price`,
`prep_time`, `category`, and `nutrition_score` describe the item in that row.

## Run

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Train by uploading the dataset:

```bash
curl -X POST http://localhost:8000/train -F "dataset=@data\\ratings.csv"
```

Then request recommendations:

```bash
curl -X POST http://localhost:8000/recommend ^
  -H "Content-Type: application/json" ^
  -d "{\"user_id\":\"student-1\",\"break_minutes\":15,\"budget\":150,\"limit\":5}"
```

## Train with both demo datasets

From the project root, run:

```powershell
ml-service\.venv\Scripts\python.exe ml-service\train_recommender.py
```

This combines the original Indian-food ratings with
`expanded_food_recommendation_dataset_300.csv` and replaces the local
`artifacts/recommender.joblib` used by `/recommend`. The six new foods receive
distinct item IDs so their ratings are not mixed with the original catalog;
their names are retained for matching recommendations to the sample menu.

## Demand forecasting

Required training columns:

```text
item_id,hour,demand
```

Optional column:

```text
day_of_week
```

Train and predict:

```bash
curl -X POST http://localhost:8000/train/demand -F "dataset=@data\demand.csv"
curl -X POST http://localhost:8000/predict/demand ^
  -H "Content-Type: application/json" ^
  -d "{\"item_id\":\"1\",\"hour\":12,\"day_of_week\":0}"
```

## Sentiment analysis

Required training columns:

```text
text,sentiment
```

The sentiment value must be `positive`, `neutral`, or `negative`. Analyze feedback
without a trained model uses a built-in local keyword fallback.

```bash
curl -X POST http://localhost:8000/train/sentiment -F "dataset=@data\feedback.csv"
curl -X POST http://localhost:8000/analyze/sentiment ^
  -H "Content-Type: application/json" ^
  -d "{\"text\":\"The meal was fresh but the wait was slow\"}"
```
