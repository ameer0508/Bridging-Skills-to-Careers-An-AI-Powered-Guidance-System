# System Architecture: SkillBridge

This document outlines the software architecture, design principles, and directory conventions for **SkillBridge**.

---

## 🏛️ System Overview

SkillBridge is built as a three-tier decoupled system designed for scalability, modularity, and high maintainability.

```mermaid
graph TD
    Client[React Frontend - Vite] <-->|HTTPS / REST| Backend[Express Backend API]
    Backend <-->|MongoDB Driver| DB[(MongoDB Database)]
    Backend <-->|HTTP / JSON| AIService[FastAPI AI Service]
```

### 1. Presentation Layer (Frontend)

- **Technology:** React 19, Vite, TypeScript, Tailwind CSS v4.
- **Architectural Pattern:** Feature-First Architecture.
- **State Management:** Zustand for lightweight global state, TanStack Query for caching and server-state synchronization.
- **Core Principle:** Isolated features, clear component boundaries, minimal component re-renders.

### 2. Business Logic Layer (Backend API)

- **Technology:** Node.js, Express.js, TypeScript.
- **Architectural Pattern:** Layered architecture: routes → controllers → services → models.
- **Core Principle:** Separation of concerns. Routes declare paths and middleware, controllers handle request/response formatting, services hold the business rules and scoring, and Mongoose models define the stored data. A few services (authentication, users, resumes) read and write through small repositories. Winston handles unified logging.

### 3. Intelligence Layer (AI Service)

- **Technology:** Python, FastAPI, Uvicorn, pdfplumber / PyMuPDF and python-docx for reading resumes, and the Google GenAI SDK for the optional AI provider.
- **Architectural Pattern:** Independent Service Architecture.
- **Core Principle:** Decoupled computing. Resume text extraction, rule-based parsing against the shared skill lexicon, and calls to the AI provider run in Python. No machine-learning model is used for parsing or skill normalisation: the resume parsers (`resume_intelligence/`) and the skill engine (`skill_intelligence/rule_based_skill_engine.py`) are regular expressions, keyword lists and fixed tables. Embeddings and vector search are not used. Only the backend may call this service, with a shared internal key.

---

## 📂 Folder Structures & Conventions

### Frontend (`frontend/src/`)

We employ a **Feature-First** structure. While generic configurations sit in core directories, feature-specific modules are grouped in `src/features/<feature-name>`.

```text
src/
├── app/          # App entry wrappers, providers, and route routing configs
├── assets/       # Static assets (images, icons)
├── components/   # Pure UI components (Buttons, Cards, Modals)
├── config/       # Environment & package initialization parameters
├── constants/    # Fixed data structures and configs
├── contexts/     # React state contexts (e.g. Theme, Authentication)
├── features/     # Feature-based folder architecture
│   └── resume/   # Example Feature Folder
│       ├── api/          # Feature API request handlers
│       ├── components/   # Feature-specific UI components
│       ├── hooks/        # Feature custom hooks
│       ├── store/        # Feature state (Zustand slice)
│       ├── types/        # Feature types
│       └── utils/        # Feature utilities
├── hooks/        # Global custom React hooks
├── layouts/      # Shell templates (SidebarLayout, CleanLayout)
├── lib/          # Custom third-party clients (axios, react-query)
├── providers/    # App context providers
├── routes/       # React Router path matching config
├── services/     # Cross-feature business services
├── shared/       # Reusable shared items
├── store/        # Core global Zustand store
├── styles/       # Tailwind directive and root CSS rules
├── theme/        # Theme configuration variables
├── types/        # Global TypeScript interfaces
└── utils/        # Global utility functions
```

### Backend (`backend/src/`)

We employ a **Layered Architecture** to segregate REST handling, business rules, database access, and configuration settings.

```text
src/
├── app.ts          # Express app: security middleware, rate limits and router mounts
├── server.ts       # Entry point: database connection, startup jobs, graceful shutdown
├── config/         # Environment validation (Zod), logger, zero-cost policy, market sources, feature flags
├── controllers/    # Request/response handling for each route group
├── middlewares/    # Authentication, diagnostics access, error handler, request logger, uploads, validation, rate limits
├── models/         # Mongoose schema definitions (DB entities)
├── repositories/   # Data access for users, refresh tokens and resumes
├── routes/         # Router declarations under /api/v1 (system.ts: /, /health, /api/v1/realtime, /api/v1)
├── scripts/        # Command-line jobs (legacy migration, user restore, market import, recording purge, match refresh)
├── seed/           # Fixed catalogues: career taxonomy, skill lexicon, question banks, exams, learning resources
├── services/       # Business logic and scoring, grouped in sub-folders by domain (market, interview, exams, ...)
├── tests/          # Backend test suite (runAllTests.ts) and its helpers
├── types/          # Express request extensions
├── utils/          # Small shared helpers (skill matching, JWT, per-user locks, versions)
└── validators/     # Request payload validation rules (Zod)
```

### AI Service (`ai/`)

FastAPI application structured for clean endpoint routing, configuration isolation, and model modularity.
It serves only the routes the backend calls, plus `/api/v1/health` and a developer status page.

```text
app/
├── core/                        # Settings (Pydantic Settings), logging, service-key security
├── config/                      # AI provider configuration
├── routers/                     # FastAPI routers, one per endpoint group
├── schemas/                     # Request and response models (Pydantic)
├── services/                    # Text extraction and the service layer behind each router
├── gateway/                     # AI gateway: provider chain, cache, rate limits, retries
├── providers/                   # Provider adapters (local Ollama, Gemini, development mock, blocked paid ones)
├── prompts/                     # Prompt templates
├── cost_policy/                 # Zero-cost provider policy, registry and audit
├── observability/               # AI gateway audit log
├── explanations/                # Prompts and checks for the four guidance explanations
├── resume_intelligence/         # Rule-based resume parsers
├── skill_intelligence/          # Rule-based skill normalisation
├── recommendation_intelligence/ # Rule-based recommendations
├── roadmap_intelligence/        # Rule-based roadmap planning
├── multilingual/                # Language detection, document reading and OCR
├── resources/                   # Shared skill lexicon (mirrored in the backend)
├── utils/                       # Response envelope, cache, rate limiter, retries, cost tracking
└── main.py                      # App, middleware and router registration
```

---

## 🔒 Security & Data Flow Principles

1. **Authentication:** Short-lived JWT access tokens and rotating refresh tokens stored in the database.
2. **Environment Isolation:** Secrets and configurations are loaded strictly from `.env` files and validated at startup using **Zod** (Backend/Frontend) and **Pydantic** (AI Service).
3. **Data Integrity:** Strict input data validation on both frontend and backend using **Zod** and **Pydantic**.
4. **Resilience:** Express backend handles unhandled rejections, exceptions, and executes a **graceful shutdown** on receipt of SIGTERM/SIGINT, closing MongoDB client connection pools and HTTP listeners.
