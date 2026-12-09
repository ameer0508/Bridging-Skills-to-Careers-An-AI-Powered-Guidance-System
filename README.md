# SkillBridge

**Bridging Skills to Careers — an evidence-aware AI-powered guidance system**

SkillBridge helps users turn a resume or manual profile into understandable career guidance:
it identifies skills and evidence, compares the profile with career requirements, calculates
readiness and skill gaps, recommends learning actions, tracks opportunities, and supports
interview preparation.

The project combines deterministic career scoring with optional, explicitly controlled AI
assistance. Its career scores are not hiring predictions or employability guarantees.

## Table of contents

- [Overview](#overview)
- [Product workflow](#product-workflow)
- [Key capabilities](#key-capabilities)
- [Feature status](#feature-status)
- [What makes SkillBridge distinctive](#what-makes-skillbridge-distinctive)
- [System architecture](#system-architecture)
- [Technical stack](#technical-stack)
- [AI and career intelligence](#ai-and-career-intelligence)
- [Database and data model](#database-and-data-model)
- [API overview](#api-overview)
- [Repository layout](#repository-layout)
- [Getting started locally](#getting-started-locally)
- [Environment configuration](#environment-configuration)
- [Running with Docker](#running-with-docker)
- [Testing and verification](#testing-and-verification)
- [Security and privacy](#security-and-privacy)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Overview

SkillBridge is a full-stack career guidance platform intended for students and early-career users.
It connects profile information, resume evidence, career readiness, learning plans, job
application tracking and interview practice in one account-scoped application.

The core journey is:

1. Register and complete onboarding.
2. Upload a PDF or DOCX resume or enter a unified manual profile.
3. Review normalized skills and evidence.
4. Compare the profile with career requirements.
5. Identify readiness dimensions and missing or uncertain skills.
6. Build a roadmap and prioritize the next useful action.
7. Search or save opportunities and track applications.
8. Practice interviews and review structured reports.

SkillBridge is not a static resume parser or a list-only job portal. It preserves evidence sources,
recalculates derived records after relevant profile changes, and presents a per-requirement view
of how each career score was reached.

## Product workflow

```mermaid
flowchart TD
    A[Register and sign in] --> B[Complete career-domain onboarding]
    B --> C{Resume or manual profile}
    C -->|Resume| D[PDF or DOCX extraction]
    C -->|Manual| E[Education, experience, projects and skills]
    D --> F[Deterministic skill and evidence extraction]
    E --> F
    F --> G[Normalize skills and rebuild evidence]
    G --> H[Evaluate career matches]
    H --> I[Calculate readiness and skill gaps]
    I --> J[Generate recommendations and roadmap]
    J --> K[Prioritize actions and practice projects]
    K --> L[Search and track opportunities]
    L --> M[Prepare and complete interviews]
    M --> N[Recalculate profile-derived results]
```

Profile changes trigger recalculation of matching, readiness and related guidance. Resume jobs and
derived records are owner-scoped and are kept separate from a user's stored source profile.

## Key capabilities

### Profile and resume intelligence

- Account registration, onboarding and unified profile editing.
- PDF and DOCX upload, replacement, reprocessing and deletion.
- Resume text extraction and deterministic section, experience, education, project,
  certification and skill parsing.
- Optional OCR fallback for scanned or damaged PDF pages.
- Manual skill, experience, project, education and certification entry.
- Resume-versus-manual profile merge and evidence review.

### Evidence-based skill intelligence

- Normalized skill names and aliases.
- Evidence scores with points for experience, projects, education, certifications and listings.
- Diminishing returns for repeated evidence.
- Separate evidence provenance for assessments, self-attestation and resume statements.
- Skill freshness and revalidation records.
- Proficiency estimates that describe resume evidence, not validated real-world mastery.

### Career matching and readiness

- Active career taxonomy backed by MongoDB.
- Weighted career requirements with required, preferred and supporting importance.
- Deterministic career match scores and per-requirement breakdowns.
- Readiness dimensions for technical skills, professional experience, projects, and education.
- Missing required skills, evidence basis and non-predictive readiness interpretation.
- Target-career synchronization and recalculation after relevant profile updates.

### Career Lab

- Compare two to four careers.
- Run hypothetical profile changes without saving them as user evidence.
- Compare before-and-after career scores.
- Rank counterfactual changes and generate staged transition plans.
- Inspect dated skill evidence and supported market or live-listing states.

Some local-AI explanations in Career Lab are experimental and disabled unless
`ENABLE_LOCAL_AI_EXPLANATIONS=true` is configured.

### Learning and next-best actions

- Career recommendations and phased learning roadmaps.
- Roadmap scheduling, item status and progress preservation.
- Free-resource catalogue and practice-project suggestions.
- Skill assessments with once-per-skill passing evidence.
- Portfolio entries that can add evidence and optionally publish through a private share link.
- Activity streaks, notifications and learning preferences.

### Job discovery and applications

- Job search and filtering with labelled demo or live-provider states.
- Job matching, saving and status history.
- Notes and follow-up reminders.
- Manual application recording and dated application events.
- Application outcome analytics where enough data and denominators are available.

### Interviews and evaluation

- Mock interview sessions grounded in the user's role and stored profile.
- Question banks and optional AI-generated questions.
- Rule-based fallback scoring and interview reports.
- Follow-up questions, technical assessments and role rubrics.
- Session history and progress tracking.
- Voice recording and browser dictation features with consent and retention controls.

### Command Center and administration

- Career Command Center snapshot of profile, skills, roadmap, opportunities and interviews.
- Application and learning history.
- Diagnostics and AI observability screens.
- Restricted administrator/diagnostics access for operational views.

## Feature status

| Feature | Status | Evidence |
|---|---|---|
| Registration, login, refresh and logout | Implemented | Auth routes, rotating refresh-token model and backend security tests |
| Resume PDF/DOCX upload and lifecycle | Implemented | Resume route, service and lifecycle tests |
| Manual unified profile | Implemented | Unified profile route and profile merge services |
| Evidence-weighted skill extraction | Implemented | Evidence calculator and skill relationship data |
| Deterministic career matching | Implemented | Career scoring engine and match tests |
| Readiness and gap analysis | Implemented | Readiness calculator and readiness tests |
| Career Lab what-if and transition plans | Implemented | Career scenario service and lab tests |
| Learning roadmap and recommendations | Implemented | Roadmap, recommendation and scheduling services |
| Job search and application tracking | Implemented | Opportunity and application routes and tests |
| Interview question and rubric systems | Implemented | Interview services and question/rubric tests |
| Local Tesseract OCR | Implemented | AI multilingual OCR module and Docker image |
| Optional local Ollama assistance | Implemented with configuration | Ollama provider and internal AI gateway |
| Live external job and market sources | Partial / optional | Provider states are labelled unavailable or off when not enabled |
| Experimental AI/workspace modules | Partial | Some routes and workspaces exist but are marked demo or illustrative |
| Real deployment or load verification | Not verified | No claim of production hosting or real-user testing |

## What makes SkillBridge distinctive

### Implemented evidence-first evaluation

Career matching and readiness are deterministic. Extracted evidence earns points; AI is not
silently replacing the score. Repeated mentions yield diminishing evidence, while roles, projects,
certifications and assessments add different kinds of support.

### Explainable career results

Career matches retain requirement-level status, weight and possible/earned points. Readiness
retains dimensions and the evidence basis behind the overall figure.

### Counterfactual Career Lab

Career Lab applies hypothetical changes to an in-memory copy of a user's skills and uses the same
scoring engine as persistent career matches. It does not write hypothetical profile changes.

### Adaptive next-action ranking

Next-best-action ranking combines requirement impact, existing evidence, prerequisites, effort
and learning capacity. Project and portfolio actions can explain a hypothetical score effect.

### Cost-controlled AI separation

The AI gateway applies a provider registry and zero-cost policy before any call. Personal-data
features are limited to approved providers. The mock provider is test-only and is not used for
chat, interview questions or interview scoring.

## System architecture

```mermaid
flowchart LR
    Browser[React 19 browser application] -->|HTTP or same-origin proxy| Nginx[Nginx]
    Nginx -->|/api/v1| Backend[Express TypeScript backend]
    Browser -->|Development direct API| Backend

    Backend -->|Mongoose| Mongo[(MongoDB)]
    Backend -->|Internal service key| AI[FastAPI AI service]

    AI -->|Rule-based parsing| Resume[Resume intelligence]
    AI -->|Optional OCR| OCR[Tesseract]
    AI -->|Optional local provider| Ollama[Ollama and Qwen3]
    AI -->|Policy-controlled| Gemini[Gemini, explicitly gated]

    Backend -->|Optional providers| Jobs[Job providers]
    Backend -->|Optional provider| Email[Resend]

    subgraph Docker Compose
        Nginx
        Backend
        Mongo
        AI
        Ollama
    end
```

The browser does not call the AI service directly. In Docker, nginx publishes the frontend on port
3000 and proxies `/api` to the backend on port 5000. MongoDB and the AI service remain on the
internal Compose network.

Ollama is attached only to a private AI network. It is not published to the host, and the backend
is prevented from resolving or connecting to it.

## Technical stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4 | Routing, workspaces, forms and TanStack Query state |
| Frontend state | Zustand and React Context | Authentication, theme and experience state |
| Backend | Node.js, Express, TypeScript | Routes, validation, authorization, scoring and orchestration |
| Backend data | Mongoose 8 and MongoDB 7 | User, resume, skill, career and application persistence |
| AI service | Python 3.11 and FastAPI | Internal resume and optional AI processing |
| OCR | Tesseract, PyMuPDF and pdfplumber | Document text and scanned-page extraction |
| Local AI | Ollama with `qwen3:4b-instruct-2507-q4_K_M` | Optional chat and local explanation processing |
| Infrastructure | Docker Compose and nginx | Service orchestration and browser-facing proxy |
| Testing | tsx, pytest, Playwright Core and axe-core | Backend, AI and browser automation |

## AI and career intelligence

### Resume parsing

The FastAPI resume pipeline first extracts text from PDF or DOCX files. It then applies layout
detection, section classification and isolated deterministic parsers for personal information,
skills, experience, education, projects, certifications and languages.

Supported formats are PDF and DOCX, with a 5 MB upload limit. OCR is a fallback for scanned or
demonstrably damaged PDF pages rather than a default step for clean documents.

### OCR

The Docker AI image includes Tesseract and the English, Hindi, Telugu, Tamil, Kannada and Malayalam
language data. OCR output is treated as text with confidence metadata; it is not presented as
verified resume evidence. OCR limits include page count, total time, page timeout, DPI and pixel
budget.

### Skill evidence

The backend matches canonical skill names and aliases using whole-term logic. Evidence scoring
awards:

- 40 points for the first matching experience, with 15 and 5 for subsequent roles.
- 25 points for the first matching project, with 10 and 5 subsequently.
- 15 points for education.
- 30 points for certification.
- 10 points for a resume listing.
- 15 points once for a passed SkillBridge skill assessment.

The final evidence score is capped at 100. It is an evidence estimate, not a proficiency
certification.

### Career score

For each career requirement:

```text
points possible = requirement weight × importance multiplier
```

The importance multiplier is 3 for required, 2 for preferred and 1 for supporting requirements.
Earned credit ranges from 50% to 100% of the possible points according to the candidate's evidence
score. A penalty reduces the result when required skills are missing. The result is rounded to a
0–100 match score and is explicitly not a hiring prediction.

### Readiness score

Readiness combines four dimensions:

- Technical skills: 50%
- Professional experience: 25%
- Project portfolio: 15%
- Education and certifications: 10%

A hard penalty applies for missing required requirements. The final tier describes evidence:
early stage, developing, solid foundation or strong evidence. It is not calibrated as an interview
or hiring outcome.

### AI assistance

AI is used selectively for resume enhancement, chat, interview text generation/evaluation,
structured explanations and the modular AI workspaces. The local default is Ollama. Gemini is
off unless enable and no-billing attestation flags are both present. Paid or unverified providers
are blocked by the runtime cost policy.

When local AI is unavailable or a provider response fails, the application uses a labelled rule,
bank or stored-data fallback. The fallback is not represented as an AI response.

## Database and data model

MongoDB stores the main account and derived-career entities. Important collections include:

| Entity | Purpose |
|---|---|
| `User` | Account identity, profile, onboarding and career preferences |
| `RefreshToken` | Rotating authentication refresh sessions |
| `Resume` / `ParsedResume` | Stored document metadata and extracted profile data |
| `Skill` / `UserSkill` | Skill taxonomy, aliases and evidence records |
| `Career` / `CareerRequirement` | Career taxonomy and weighted requirements |
| `CareerMatch` | Persistent match scores and requirement breakdowns |
| `CareerReadiness` / `GapAnalysis` | Readiness dimensions and missing evidence |
| `Recommendation` / `LearningRoadmap` | Next actions and saved roadmap progress |
| `SavedOpportunity` | Saved jobs and application status history |
| `InterviewSession` / `TechnicalAssessment` | Interview, recording and assessment records |
| `PortfolioEntry` | Evidence-backed public/private portfolio entries |

The backend seeds and refreshes career taxonomy. Development mode can use persistent embedded
MongoDB storage at `backend/data/local_db` instead of requiring a separately installed database.

## API overview

The backend API is rooted at `/api/v1`. Major route groups are:

| Domain | Base path | Examples |
|---|---|---|
| Authentication | `/api/v1/auth` | Register, login, refresh, logout |
| User profile | `/api/v1/users` | Profile, unified profile, notifications, account deletion |
| Resume | `/api/v1/resumes` | Upload, replace, reprocess, evidence review, download |
| Skills | `/api/v1/skills` | User skills, freshness, assessments, relationship graph |
| Careers | `/api/v1/careers` | Matches, domains, Career Lab, transition plans |
| Readiness | `/api/v1/readiness` | Career readiness and evidence basis |
| Roadmaps | `/api/v1/roadmap` | Generate, inspect and update roadmap items |
| Recommendations | `/api/v1/recommendations` | Ranked recommendations and next actions |
| Opportunities | `/api/v1/opportunities` | Search, save, status and reminders |
| Applications | `/api/v1/applications` | Manual applications and status events |
| Interviews | `/api/v1/interviews` | Sessions, reports and history |
| Portfolio | `/api/v1/portfolio` | Shared and private evidence entries |

The full route inventory is maintained in [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md).
Authenticated routes require a bearer access token; refresh/logout also accept the refresh cookie
or request body according to the route implementation.

## Repository layout

```text
frontend/       React application and workspace routes
backend/        Express API, Mongoose models, services and tests
ai/             FastAPI service, parsing, OCR and provider gateway
e2e/            Playwright Core browser and Docker smoke automation
docs/           Architecture, deployment, API, privacy and verification docs
scripts/        Repository/report-generation utilities
demo/           Synthetic demonstration material
.github/        GitHub Actions workflows
```

The README deliberately does not enumerate every experimental module. The route and test
inventory is the authoritative place for the current API surface.

## Getting started locally

### Requirements

- Node.js 24 for the development environment described by the repository.
- pnpm.
- Python 3.11 for the AI service.
- Docker Desktop only for the container stack.
- Tesseract for local OCR.
- Ollama only if local generative features are enabled.

### 1. Install JavaScript dependencies

```powershell
pnpm install
```

### 2. Start the AI service

```powershell
cd ai
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

macOS/Linux:

```bash
cd ai
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Start the backend

Open a second terminal at the repository root:

```powershell
pnpm dev:backend
```

The backend normally starts on port 5000. In development, a localhost MongoDB setting uses a
persistent embedded MongoDB under `backend/data/local_db`; no external MongoDB installation is
required for that mode.

### 4. Start the frontend

Open a third terminal:

```powershell
pnpm dev:frontend
```

Open `http://localhost:3000`. Register a local account, complete onboarding and upload a PDF or
DOCX resume or enter profile data manually.

## Environment configuration

Copy examples only when you need to override a default:

- [`backend/.env.example`](backend/.env.example)
- [`ai/.env.example`](ai/.env.example)
- [`frontend/.env.example`](frontend/.env.example)

Never commit real secrets.

### Core backend variables

| Variable | Required | Purpose |
|---|---:|---|
| `PORT` | No | Backend port; default 5000 |
| `MONGODB_URI` | No | MongoDB connection; localhost uses embedded development storage |
| `FRONTEND_URL` | No | Browser origin allowed by CORS |
| `AI_SERVICE_URL` | No | Internal AI-service base URL |
| `INTERNAL_SERVICE_KEY` | Production | Shared backend/AI credential |
| `JWT_ACCESS_SECRET` | Production | Access-token signing secret |
| `JWT_REFRESH_SECRET` | Production | Refresh-token signing secret |
| `UPLOAD_DIR` | No | Resume and generated upload storage |
| `LOG_DIR` | No | Backend log directory |

### AI and provider variables

| Variable | Required | Purpose |
|---|---:|---|
| `ENABLE_LOCAL_MODEL` | No | Enable local Ollama processing |
| `LOCAL_MODEL_ENDPOINT` | For local AI | Loopback endpoint or fixed Docker service endpoint |
| `LOCAL_MODEL_NAME` | No | Ollama model name |
| `SKILLBRIDGE_ENABLE_GEMINI` | No | Explicit Gemini opt-in |
| `SKILLBRIDGE_GEMINI_NO_BILLING_ATTESTED` | With Gemini | Operator attestation that billing is absent |
| `GEMINI_API_KEY` | For Gemini | Optional conditional provider credential |
| `OCR_ENABLED` | No | Enable Tesseract fallback |
| `TESSERACT_CMD` | No | Override the Tesseract executable path |
| `AI_AUDIT_RETENTION_DAYS` | No | AI audit retention period |

External job providers and email are separate, explicit opt-ins. JSearch is policy-blocked in the
current zero-cost configuration. Resend and Himalayas remain disabled unless their enable flags
and credentials are configured according to the environment examples.

## Running with Docker

Create a root `.env` from `.env.example`, set three independent production secrets and then run:

```powershell
docker compose up --build -d
```

Public host ports:

| Service | Host port | Purpose |
|---|---:|---|
| Frontend/nginx | 3000 | Browser application |
| Backend | 5000 | HTTP API |

MongoDB and the AI service are internal-only. Ollama also remains on an internal-only network
and exposes no host port.

Health:

```powershell
docker compose ps
curl http://localhost:5000/health
curl http://localhost:3000
```

Stop the stack:

```powershell
docker compose down
```

Docker volumes preserve MongoDB, backend storage and AI storage. Ollama models use a separate
shared model volume. Docker Compose creates the Ollama model directories and, because no model is
downloaded automatically, local generation remains unavailable until the operator downloads the
approved model.

To pull the documented Ollama model:

```powershell
docker compose --profile setup run --rm ollama-pull
docker compose up -d
```

## Testing and verification

### Frontend

```powershell
pnpm typecheck
pnpm lint
pnpm build
```

The frontend build performs TypeScript checking and a Vite production build.

### Backend

```powershell
pnpm test
```

This runs the comprehensive backend suite on an isolated in-memory database with a fake AI service.
The suite includes P0 and P1 security/functional regression tests. Backend build and lint commands
are:

```powershell
pnpm --filter backend build
pnpm --filter backend typecheck
pnpm --filter backend lint
```

### AI service

```bash
cd ai
python -m pytest
```

The AI suite covers OCR, extraction, multilingual behavior, provider integrity, runtime cost
enforcement and observability. Provider calls are mocked or fail closed.

### Browser tests

```powershell
cd e2e
E2E_TEST_FILE=./tests/<suite>.mjs node run.mjs
```

The browser package uses Playwright Core with an isolated stack and synthetic test data. It does
not replace manual browser testing.

### Docker validation

The repository includes a GitHub Actions workflow at
[`.github/workflows/docker-smoke.yml`](.github/workflows/docker-smoke.yml). It validates Compose,
builds and starts the stack and exercises synthetic authentication and resume-to-career behavior.
The workflow must be run on a CI runner or explicitly invoked; local Docker Compose validation
alone does not prove end-to-end runtime health.

## Security and privacy

Implemented safeguards include:

- Helmet security middleware and an allow-list CORS policy.
- Zod request validation and normalized application error responses.
- Bearer access tokens with rotating refresh-token sessions.
- Refresh-token reuse detection and logout revocation.
- Account-scoped route checks and 404 responses for inaccessible records.
- Password hashing and account-deletion cleanup.
- Per-IP API rate limiting and protected notification and diagnostic endpoints.
- CSP and security headers in nginx.
- Internal shared-key authentication for backend-to-AI calls.
- Private Docker storage and internal-only AI/MongoDB networking.
- Provider fail-closed behavior and currency/quota controls.
- Redacted AI audit logs containing codes and timings rather than request content.
- Resume and voice-recording retention controls.

These safeguards are security engineering measures, not a certification or claim of complete
privacy, regulatory compliance or penetration-test approval.

## Known limitations

- Career evidence uses a curated skill lexicon and deterministic rules, not semantic embeddings.
- OCR is not installed as a desktop dependency in local development unless Tesseract is present.
- Scanned resume quality depends on available language data and page readability.
- Live Gemini and external job providers are optional and remain disabled or unavailable by default.
- Market forecasts and salary panels may be illustrative or unavailable without sourced data.
- Some AI agent, market and professional-workspace screens are explicitly marked as experimental
  or illustrative.
- Voice features depend on browser support and consent; browser-specific behavior is not identical.
- The project has not been deployed to a production host or load-tested.
- The full AI and browser suites may require environment-specific executables or Playwright setup.
- Readiness and match scores are evidence summaries, not hiring predictions.

## Roadmap

Future work should prioritize real-world gaps rather than expanding UI modules without evidence:

- Run the documented AI and browser suites in a reproducible desktop environment.
- Add fresh, licensed career-market data sources.
- Complete browser and accessibility verification across supported devices.
- Deploy behind a real production hosting environment.
- Add load, backup and disaster-recovery testing.
- Continue provider and dependency security upgrades.
- Expand OCR and resume-language quality where language data is available.

Existing deterministic matching, Career Lab, roadmap, interview and account features should remain
stable rather than being replaced by generative-AI decisions.

## Contributing

No formal contribution policy is documented. For a focused contribution:

1. Start from the current working branch.
2. Preserve existing P0/P1/P2 remediation work.
3. Keep frontend, backend and AI changes within their existing module boundaries.
4. Add or update focused tests with behavior changes.
5. Run typecheck, lint and the applicable test suites.
6. Do not commit secrets or local database/upload data.
7. Use the existing API, error and evidence conventions.

## License

SkillBridge is licensed under the **MIT License**. See [`LICENSE`](LICENSE).

## Acknowledgements

SkillBridge uses and builds on the following open-source technologies:

- React, Vite and the React ecosystem
- Express and Mongoose
- FastAPI, Pydantic and Python document-processing libraries
- MongoDB
- Ollama and open-source models
- Tesseract OCR
- Docker and nginx
- Playwright Core, axe-core and the repository's testing libraries
