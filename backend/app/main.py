import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api import (
    admin_content, admin_draw, admin_members, auth, gifts, members, messages, notifications,
    public, registrations, secret_santa, wishlist,
)
from app.core import db as dbmod
from app.core.config import settings
from app.core.errors import AppError, register_error_handlers
from app.core.ratelimit import check, client_ip
from app.models import RegistrationStatus, Role, User
from app.services.event_service import ensure_participant, get_event
from app.utils.email import normalize_email
from app.websockets.chat import router as chat_router

log = logging.getLogger("app")


def bootstrap() -> None:
    """Ensure the event row exists and, if configured, an admin for ADMIN_BOOTSTRAP_EMAIL."""
    with dbmod.SessionLocal() as db:
        event = get_event(db)
        if settings.admin_bootstrap_email:
            email = normalize_email(settings.admin_bootstrap_email)
            # Only the deployer controls this setting, so a configured email with no account yet becomes an admin,
            # even if an earlier (mistyped) bootstrap email already created a different admin.
            if not db.scalar(select(User.id).where(User.email == email)):
                admin = User(full_name=settings.admin_bootstrap_name, email=email, role=Role.ADMIN,
                             registration_status=RegistrationStatus.APPROVED)
                db.add(admin)
                db.flush()
                ensure_participant(db, event, admin, RegistrationStatus.APPROVED)
                db.commit()
                log.warning("Bootstrap admin created for %s", email)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.is_production:
        problems = settings.production_problems()
        if problems:
            raise RuntimeError("Unsafe production configuration:\n- " + "\n- ".join(problems))
    bootstrap()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Secret Santa 2026 API", version="1.0.0", lifespan=lifespan,
        description="Rotaract Club of Pune City Fortune - A Little Mystery, A Lot of Magic.",
        docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json",
    )
    register_error_handlers(app)

    @app.exception_handler(IntegrityError)
    async def _integrity(_: Request, __: IntegrityError):
        from fastapi.responses import JSONResponse
        return JSONResponse({"error": {"code": "conflict", "message": "That conflicts with existing data.", "details": None}}, status_code=409)

    app.add_middleware(
        CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        if request.url.path.startswith("/api/") and request.method != "OPTIONS":
            try:
                check(f"global:{client_ip(request)}", 300, 60)
            except AppError as e:
                from fastapi.responses import JSONResponse
                return JSONResponse({"error": {"code": e.code, "message": e.message, "details": e.details}}, status_code=429, headers=e.headers)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"  # private data must never sit in shared caches
        if settings.is_production:
            response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
        return response

    api = APIRouter(prefix="/api")
    for r in (auth.router, registrations.router, public.router, members.router, wishlist.router, secret_santa.router,
              messages.router, gifts.router, notifications.router, admin_members.router, admin_draw.router,
              admin_content.router, chat_router):
        api.include_router(r)
    app.include_router(api)

    @app.get("/api/health", tags=["Health"])
    def health():
        return {"status": "ok"}

    if not settings.is_production and not settings.cloudinary_enabled:
        Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
        app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")
    return app


app = create_app()
