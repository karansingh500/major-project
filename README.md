# CampusBite

CampusBite is a university cafeteria platform for browsing menus, ordering meals,
and managing cafeteria operations. It includes student, kitchen, and university
admin experiences, with optional machine-learning features for meal
recommendations and cafeteria planning.

## Features

- **Student portal:** browse a university's menu, place and track orders, and
  manage a class timetable.
- **Kitchen dashboard:** view and update incoming orders, with live order
  updates.
- **University admin dashboard:** manage the university menu, users, and staff
  invitation code.
- **Cafeteria ML service:** train and serve meal recommendations, preparation
  time predictions, demand forecasts, and feedback sentiment analysis.
- **Timetable-aware suggestions:** timetable images are read in the browser;
  students review recognized class times before saving their schedule.

Accounts, menus, and orders are scoped to a university by the backend.

## Project structure

```text
frontend/       React 19 + Vite web app
backend/        Express API, Socket.IO updates, and PostgreSQL migrations
ml-service/     FastAPI service for recommendation and prediction models
```

The database is PostgreSQL; the project is configured to work with Neon.

## Requirements

- Node.js and npm
- Python 3.10 or later
- A PostgreSQL database (a Neon database is supported)

## Local setup

### 1. Install the JavaScript dependencies

Run this from the project root:

```powershell
npm run install:all
```

### 2. Configure the backend

Copy the example environment file into the project root:

```powershell
Copy-Item backend\.env.example .env.local
```

Edit `.env.local` and set at least:

```dotenv
DATABASE_URL=your-postgresql-connection-string
JWT_SECRET=use-a-long-random-secret
```

`DATABASE_URL_UNPOOLED` is optional and can be set to your database's direct
connection string for running migrations. Other optional settings include
`CLIENT_URL` (defaults to `http://localhost:5173`) and `PORT` (defaults to
`3001`). Keep `.env.local` private; never commit real credentials or setup
codes.

### 3. Apply database migrations

From the project root:

```powershell
npm --prefix backend run db:migrate
```

This applies the SQL migrations and seeds the demo university's sample menu.

### 4. Set up and run the ML service

From the project root:

```powershell
python -m venv ml-service\.venv
ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt
```

### 5. Start the services

Run each command in its own terminal from the project root:

```powershell
npm run dev:backend
```

```powershell
npm run dev:frontend
```

```powershell
npm run dev:ml
```

The frontend is available at `http://localhost:5173`, the backend API at
`http://localhost:3001`, and the ML service at `http://localhost:8000`.
The backend health endpoint is `http://localhost:3001/api/health`; the ML
service health endpoint is `http://localhost:8000/health`.

The frontend uses `VITE_API_URL` and `VITE_ML_API_URL` when provided; by default
they point to the local backend and ML service URLs above.

## Add a university

From the **Cafeteria Partner** dashboard, open **Add university** and enter a
name and URL slug. This creates a university with the sample menu and displays
a one-time staff invitation code. A partner can then register by entering the
same cafeteria name; the first partner account is attached to that university.

Alternatively, from the project root, run:

```powershell
npm --prefix backend run university:create -- "Example University" example-university
```

New partners can register through **Cafeteria Partner** by entering their name
and cafeteria name. Registration creates the cafeteria and partner-admin
account immediately, without an approval step, and initializes the six-item
sample menu. The migration command also adds any missing sample items to all
active cafeterias without replacing existing items. These are demo listings;
partners should update availability and pricing to match their real offerings.
Only allow signups from people you trust to create and administer a cafeteria.

## ML service

The ML service stores trained model files under `ml-service/artifacts/`; these
are generated locally and should not be committed. Training datasets are
uploaded as CSV files to the service endpoints. See
[ml-service/README.md](./ml-service/README.md) for the expected CSV columns and
example training and prediction requests.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev:frontend` | Start the Vite frontend |
| `npm run dev:backend` | Start the Express API in development mode |
| `npm run dev:ml` | Start the FastAPI ML service |
| `npm run build:frontend` | Build the frontend for production |
| `npm run lint:frontend` | Lint the frontend |
| `npm --prefix backend run db:migrate` | Apply pending database migrations |
| `npm --prefix backend run university:create -- "Example University" example-university` | Create a university and generate a staff invitation code |

## Security notes

- Never commit `.env.local`, passwords, database connection strings, JWT
  secrets, invitation codes, or private keys.
- Use a strong, unique `JWT_SECRET` outside local development.
- Do not commit uploaded datasets or generated model artifacts unless they have
  been reviewed and are intended to be public.
- Email verification and unique, per-person staff invitations are not currently
  implemented. Cafeteria partner signup is open and activates the new cafeteria
  immediately, so add verification or approval before exposing it publicly.
