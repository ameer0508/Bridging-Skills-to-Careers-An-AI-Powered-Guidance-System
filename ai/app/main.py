from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config.ai_config import ai_config
from app.core.config import settings
from app.core.logging import logger
from app.core.security import verify_internal_request
from app.routers import (
    analytics,
    career,
    chat,
    explain,
    extract,
    health,
    interview_evaluation,
    multilingual,
    observability,
    readiness,
    recommendations,
    resume_intelligence,
    roadmap,
    skills,
    status_page,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("SkillBridge Enterprise AI Intelligence Layer starting...")
    logger.info(f"Service configured for [{settings.ENV}] mode on port {settings.PORT}")
    logger.info(f"Primary AI Provider: [{ai_config.primary_provider}] | Mock Enabled: [{ai_config.enable_mock_provider}]")
    yield
    logger.info("SkillBridge Enterprise AI Intelligence Layer shutting down...")

app = FastAPI(
    title="SkillBridge AI Intelligence Layer",
    description="Enterprise Modular AI Gateway for Resume Parsing, Skill Extraction, Career Matching, and Guidance Services",
    version="1.0.0",
    lifespan=lifespan,
    # Interactive API docs are a development aid; they are not served in production
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

# CORS: this is an internal service called server-to-server by the backend, so no browser
# origin is trusted unless explicitly listed in CORS_ALLOWED_ORIGINS.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-Internal-Service-Key", "X-Acting-User-Id"],
)

# Every router except the health check and the developer status page requires the internal
# service key, and user-scoped routes additionally require the caller to act for that same user.
internal_only = [Depends(verify_internal_request)]

# Public liveness probe and the developer status page (open locally, protected in production)
app.include_router(health.router)
app.include_router(status_page.router)

# Routes the backend calls (backend/src/services/AIClientService.ts and siblings)
app.include_router(extract.router, dependencies=internal_only)
app.include_router(skills.router, dependencies=internal_only)
app.include_router(chat.router, dependencies=internal_only)
app.include_router(explain.router, dependencies=internal_only)
app.include_router(interview_evaluation.router, dependencies=internal_only)
app.include_router(career.router, dependencies=internal_only)
app.include_router(readiness.router, dependencies=internal_only)
app.include_router(recommendations.router, dependencies=internal_only)
app.include_router(roadmap.router, dependencies=internal_only)
app.include_router(analytics.router, dependencies=internal_only)
app.include_router(resume_intelligence.router, dependencies=internal_only)
app.include_router(multilingual.router, dependencies=internal_only)
app.include_router(observability.router, dependencies=internal_only)
