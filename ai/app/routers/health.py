from fastapi import APIRouter, Request
from app.cost_policy import runtime_policy
from app.gateway.ai_gateway import ai_gateway
from app.config.ai_config import ai_config
from app.core.security import has_valid_service_key

router = APIRouter(prefix="/api/v1/health", tags=["Health"])


@router.get("")
async def health_check(request: Request):
    """
    Liveness probe. Unauthenticated callers (load balancers, container health checks) only
    learn that the service is up. Provider configuration details are returned solely to
    callers presenting the internal service key.
    """
    minimal = {"status": "healthy", "service": "SkillBridge AI Intelligence Layer"}

    if not has_valid_service_key(request):
        return minimal

    providers_status = {}
    for name, provider in ai_gateway.providers.items():
        decision = runtime_policy.check(name)
        providers_status[name] = {
            "available": provider.is_available(),
            "default_model": provider.default_model,
            # Why a provider is not used, e.g. "blocked" or "not_attested"; never a secret value
            "cost_policy": "allowed" if decision.allowed else decision.reason.value,
        }

    return {
        **minimal,
        "primary_provider": ai_config.primary_provider,
        "mock_enabled": ai_config.enable_mock_provider,
        "providers": providers_status
    }
