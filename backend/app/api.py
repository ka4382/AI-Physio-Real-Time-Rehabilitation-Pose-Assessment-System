"""Same-origin local API and static SPA host."""

import json
import logging
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, Request, Response, WebSocket
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .contracts import Confirm, Credentials, Mode, Preferences, Profile, Registration, Start
from .engine.catalog import CATALOG
from .engine.demo import pose
from .reports import csv_export, pdf_export
from .settings import Settings
from .store import ACCOUNT, GUEST, Problem, Store
from .transport import Leases, Limit, local_origin

log = logging.getLogger("physio")


def error(status, message):
    return JSONResponse(
        {"error": message}, status_code=status, headers={"Cache-Control": "no-store"}
    )


def install_cookie(response, token, secure):
    name, value, duration = token
    response.set_cookie(
        name, value, max_age=duration, httponly=True, samesite="strict", secure=secure
    )


def authenticated(request: Request) -> str:
    owner = request.app.state.store.owner(request.cookies)
    if not owner:
        raise Problem(401, "Please reopen your local profile.")
    expected = request.headers.get("x-profile")
    if expected and expected != owner:
        raise Problem(409, "The active profile changed in another tab. Reload to continue.")
    return owner


Owner = Annotated[str, Depends(authenticated)]


@lru_cache(maxsize=1)
def catalog():
    return [
        ex.public() | {"preview": [pose(ex, "left", q) for q in (0, 0.5, 1)]}
        for ex in CATALOG.values()
    ]


def create_app(settings: Settings | None = None):
    settings = settings or Settings.load()
    leases = Leases()
    auth_limit = Limit(20, 60)
    traffic = Limit(600, 60)

    @asynccontextmanager
    async def lifespan(app):
        app.state.store = Store(settings)
        try:
            yield
        finally:
            app.state.store.close()

    app = FastAPI(
        title="AI-Physio",
        version="2.0.0",
        lifespan=lifespan,
        debug=False,
        docs_url=None,
        redoc_url=None,
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

    @app.exception_handler(Problem)
    async def expected(request, exc):
        return error(exc.status, exc.detail)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return error(422, "Check the submitted fields and exercise targets.")

    @app.middleware("http")
    async def policy(request: Request, call_next):
        path = request.url.path
        if path.startswith("/api/"):
            if not traffic.allowed():
                return error(429, "Too many requests. Wait a moment and retry.")
            if request.method not in ("GET", "HEAD"):
                if not local_origin(request) or request.headers.get("x-physio") != "local":
                    return error(403, "Use the same local app window.")
                size = request.headers.get("content-length", "0")
                if (
                    not size.isdecimal()
                    or len(size) > 8
                    or int(size) > 131072
                    or "transfer-encoding" in request.headers
                ):
                    return error(413, "Request too large.")
                if path in ("/api/signup", "/api/login") and not auth_limit.allowed():
                    return error(429, "Too many attempts. Wait a minute.")
        try:
            response = await call_next(request)
        except Exception as exc:
            log.error(json.dumps({"event": "request_failed", "type": type(exc).__name__}))
            return error(500, "Could not complete the request. Check the local service and retry.")
        response.headers.update(
            {
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
                "Referrer-Policy": "no-referrer",
                "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
                "Cross-Origin-Resource-Policy": "same-origin",
                "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                "Cache-Control": "no-store" if path.startswith("/api/") else "no-cache",
            }
        )
        return response

    @app.get("/api/health")
    def health():
        with app.state.store.engine.connect() as conn:
            conn.exec_driver_sql("SELECT 1")
        return {
            "status": "ok",
            "frontend": (settings.dist / "index.html").is_file(),
            "model": (settings.dist / "vision" / "pose_landmarker_lite.task").is_file(),
        }

    @app.get("/api/exercises")
    def exercises():
        return catalog()

    @app.post("/api/bootstrap")
    def bootstrap(request: Request, response: Response):
        db = app.state.store
        owner = db.owner(request.cookies)
        if not owner and request.cookies.get(ACCOUNT):
            response.delete_cookie(ACCOUNT)
            owner = db.owner({GUEST: request.cookies.get(GUEST)})
        if not owner:
            owner, token = db.guest()
            install_cookie(response, token, settings.secure)
        return db.profile(owner)

    @app.get("/api/me")
    def me(owner: Owner):
        return app.state.store.profile(owner)

    @app.post("/api/login")
    def login(data: Credentials, response: Response):
        owner, token = app.state.store.login(data)
        install_cookie(response, token, settings.secure)
        return app.state.store.profile(owner)

    @app.post("/api/signup", status_code=201)
    def signup(data: Registration, owner: Owner, response: Response):
        token = app.state.store.signup(owner, data)
        response.delete_cookie(GUEST)
        install_cookie(response, token, settings.secure)
        return app.state.store.profile(owner)

    @app.post("/api/logout")
    def logout(request: Request, response: Response, owner: Owner):
        app.state.store.logout(request.cookies.get(ACCOUNT, ""))
        response.delete_cookie(ACCOUNT)
        return {"ok": True}

    @app.put("/api/me")
    def save_profile(data: Profile, owner: Owner):
        app.state.store.set_profile(owner, data)
        return app.state.store.profile(owner)

    @app.put("/api/preferences")
    def update_preferences(data: Preferences, owner: Owner):
        app.state.store.set_preferences(owner, data)
        return data

    @app.delete("/api/me")
    def erase(data: Confirm, owner: Owner, response: Response):
        if leases.busy(owner):
            raise Problem(409, "Close active sessions before deleting your data.")
        key = GUEST if app.state.store.profile(owner)["guest"] else ACCOUNT
        app.state.store.remove(owner)
        response.delete_cookie(key)
        return {"ok": True}

    @app.post("/api/runs", status_code=201)
    def new(data: Start, owner: Owner):
        return app.state.store.create(owner, data).summary()

    @app.get("/api/runs")
    def history(owner: Owner, mode: Mode = "camera", include_open: bool = False):
        return app.state.store.history(owner, mode, include_open)

    @app.get("/api/runs/{key}")
    def detail(key: str, owner: Owner):
        return app.state.store.detail(owner, key)

    @app.delete("/api/runs/{key}")
    def remove(key: str, data: Confirm, owner: Owner):
        if leases.busy(owner, key):
            raise Problem(409, "Close the live session first.")
        app.state.store.remove(owner, key)
        return {"ok": True}

    @app.websocket("/api/runs/{run_id}/stream")
    async def stream(websocket: WebSocket, run_id: UUID):
        await leases.serve(websocket, run_id)

    def download(content, mime, filename):
        return Response(
            content,
            media_type=mime,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    @app.get("/api/runs/{key}/export/{fmt}")
    def export(key: str, fmt: Literal["csv", "pdf"], owner: Owner):
        data = app.state.store.detail(owner, key)
        if fmt == "pdf":
            return download(pdf_export(data), "application/pdf", "ai-physio-report.pdf")
        return download(csv_export([data]), "text/csv", "ai-physio-session.csv")

    @app.get("/api/export/{fmt}")
    def archive(fmt: Literal["csv", "json"], owner: Owner, mode: Mode = "camera"):
        db = app.state.store
        if fmt == "csv":
            return download(
                csv_export(db.history(owner, mode)), "text/csv", f"ai-physio-{mode}.csv"
            )
        items = [
            db.detail(owner, w["id"])
            for m in ("camera", "demo")
            for w in db.history(owner, m, True)
        ]
        content = json.dumps(
            {"profile": db.profile(owner), "sessions": items}, ensure_ascii=False, indent=2
        )
        return download(content, "application/json", "ai-physio-data.json")

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def client(path: str):
        if path == "api" or path.startswith("api/"):
            raise Problem(404, "Unknown API route.")
        root = settings.dist.resolve()
        asset = (root / path).resolve()
        if not asset.is_relative_to(root):
            raise Problem(404, "File not found.")
        if asset.is_file():
            return FileResponse(asset)
        if path.startswith(("assets/", "vision/")):
            raise Problem(404, "Missing app asset.")
        if not (root / "index.html").is_file():
            return error(503, "Build the frontend first using the setup script.")
        return FileResponse(root / "index.html")

    return app
