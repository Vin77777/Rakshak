<div align="center">

# Rakshak

### AI-Powered Indian Cybercrime Detection & Public Safety Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.13](https://img.shields.io/badge/Python-3.13-blue.svg)](https://python.org)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org)
[![Tests](https://img.shields.io/badge/Tests-75%2F75%20passing-brightgreen.svg)](#testing)

</div>

---

## What is Rakshak?

Rakshak is a full-stack AI-powered platform built for **India's fight against cybercrime**. It combines machine learning scam detection, spatial crime mapping, fraud network analysis, and citizen protection tools — all in one place with support for **13 Indian languages**.

## Features

### Core Modules

| Module | Description |
|---|---|
| **Dashboard** | Real-time threat intelligence, severity-coded alerts, ML performance metrics |
| **Heatmap** | Interactive India crime map with dark/light tiles, state drill-down, live incident overlay |
| **Network Graph** | Fraud network visualization with draggable nodes, 4 node shapes, bezier edges |
| **Currency Scanner** | Camera capture + file upload with 13-element security feature breakdown |
| **Citizen Shield** | Multilingual scam detection chatbot (13 Indian languages) |
| **Complaint Portal** | Structured cybercrime complaint filing with NCRB format |
| **Report-a-Scam** | 5-step guided wizard for reporting scams with location auto-detection |
| **Agent Orchestrator** | Visual pipeline showing multi-agent AI workflow in real-time |

### AI/ML

- **Scam Classifier v4.0** — TF-IDF + LinearSVC, **96.56% CV accuracy**
- **1,201 base samples** across 19 scam + 13 legit categories, augmented to **19,481**
- **Linguistic signal detection** — explains *why* a message is classified as scam
- **7 Indian languages** in training data

### Technical Highlights

- **Zero-infrastructure** local deployment (SQLite, no Docker required)
- **JWT auth** via httpOnly cookies with token blacklist (DB-backed)
- **Live incident feed** — NCRB-pattern based, 26 states, 80+ cities, 5-min cache
- **Threat intelligence API** — 18+ suspicious numbers, 6 active alerts
- **PWA** with offline map tile caching
- **Severity-based design system** — color encodes risk, not decoration
- **Dark mode** with proper elevation surfaces

## Tech Stack

```
Frontend:  Next.js 14, React 18, Tailwind CSS, Leaflet.js, Lucide Icons
Backend:   FastAPI, SQLAlchemy, SQLite, scikit-learn, python-jose
Testing:   pytest (75 tests), Playwright (E2E)
```

## Quick Start

### Prerequisites
- **Node.js** v18+ 
- **Python** 3.11+

### 1. Clone & Install

```bash
git clone https://github.com/prathambandre/rakshak.git
cd rakshak

# Backend
cd backend
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

### 2. Configure Environment

```bash
cd ..
cp .env.example .env
```

Edit `.env` and set:
```
DEBUG=true
SECRET_KEY=your-secret-key-here
INITIAL_ADMIN_PASSWORD=admin123
```

### 3. Start the Servers

```bash
# Terminal 1 — Backend (port 8000)
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 — Frontend (port 3000)
cd frontend
npm run dev
```

### 4. Open the App

| URL | Description |
|---|---|
| http://localhost:3000 | Frontend |
| http://localhost:8000/docs | API docs (Swagger) |
| http://localhost:8000/api/v1/health | Health check |

### 5. Register & Login

Register a new account (first user becomes admin) or use the seeded admin:
- **Phone**: `9999999999`
- **Password**: value of `INITIAL_ADMIN_PASSWORD` in `.env`

## Project Structure

```
rakshak/
├── backend/
│   ├── app/
│   │   ├── agents/          # AI agents (orchestrator, citizen shield, etc.)
│   │   ├── api/             # FastAPI routes (12 modules)
│   │   ├── data_fetchers/   # NCRB data, live incident feed
│   │   ├── ml/              # ML classifier, training data
│   │   ├── ml_models/       # Persisted model files
│   │   ├── models/          # SQLAlchemy models (7 tables)
│   │   ├── schemas/         # Pydantic schemas
│   │   ├── config.py        # Settings (reads .env from both dirs)
│   │   ├── database.py      # SQLite engine + lazy Neo4j
│   │   └── main.py          # FastAPI app, lifespan, routers
│   ├── tests/               # 75 pytest tests
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── components/      # React components (10)
│   │   ├── contexts/        # Auth, Theme contexts
│   │   ├── lib/             # API client, constants, data
│   │   └── [routes]/        # 12 page routes
│   ├── public/              # PWA manifest, icons, SW
│   ├── tailwind.config.ts   # Severity-based design system
│   └── package.json
├── .env.example
├── Dockerfile
└── docker-compose.yml
```

## API Endpoints

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/api/v1/auth/register` | POST | No | Register new user |
| `/api/v1/auth/login` | POST | No | Login (sets httpOnly cookie) |
| `/api/v1/dashboard/stats` | GET | Yes | Dashboard statistics |
| `/api/v1/incidents` | GET/POST | Yes | CRUD incidents |
| `/api/v1/analysis/scam-detect` | POST | Yes | ML scam classification |
| `/api/v1/analysis/ml-metrics` | GET | Yes | Model performance data |
| `/api/v1/live-feed/incidents` | GET | No | Live incident feed |
| `/api/v1/live-feed/geo/markers` | GET | No | Map markers with bbox filter |
| `/api/v1/threats/live-counter` | GET | No | Threat intelligence |
| `/api/v1/threats/alerts` | GET | No | Active threat alerts |
| `/api/v1/ncrb/yearly` | GET | No | NCRB yearly statistics |
| `/api/v1/currency/scan` | POST | Yes | Currency verification |

## Testing

```bash
cd backend
python -m pytest tests/ -v          # 75 tests
python -m pytest tests/ -k live     # Run live feed tests only

cd ../frontend
npx next build                       # Verify all 12 routes
```

## Docker

```bash
docker-compose up --build
```

## Design System

Rakshak uses a **severity-based color system** where color encodes risk, not decoration:

| Role | Light | Dark | Usage |
|---|---|---|---|
| Danger | `#DC2626` on `#FEF2F2` | `#F87171` on `#3F1414` | Active threats, critical alerts |
| Warning | `#D97706` on `#FFFBEB` | `#FBBF24` on `#3A2A0A` | Pending, moderate |
| Success | `#16A34A` on `#F0FDF4` | `#4ADE80` on `#0F2A18` | Verified, low risk |
| Brand | `#2563EB` | `#60A5FA` | Nav, links, primary actions |

Dark mode uses **surface elevation** (`#0B0F17` → `#131924` → `#1B2333`) instead of inverted colors.

## License

MIT
