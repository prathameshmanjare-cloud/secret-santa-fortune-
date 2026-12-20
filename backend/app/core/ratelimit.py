"""In-memory sliding-window rate limiter.

Good for a single API instance (Render free/starter). For multiple instances,
swap `_hits` for Redis; the interface (`check`) stays the same.
"""
import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, Request

from app.core.config import settings
from app.core.errors import AppError

_lock = threading.Lock()
_hits: dict[str, deque] = defaultdict(deque)


def reset_limits() -> None:
    with _lock:
        _hits.clear()


def check(key: str, limit: int, window_seconds: int) -> None:
    if not settings.rate_limit_enabled:
        return
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and now - q[0] > window_seconds:
            q.popleft()
        if len(q) >= limit:
            retry = max(1, int(window_seconds - (now - q[0])))
            raise AppError(429, "rate_limited", "Too many requests. Please slow down.", {"retry_after": retry},
                           headers={"Retry-After": str(retry)})
        q.append(now)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, limit: int, window_seconds: int):
    """Dependency factory limiting by client IP."""

    def dep(request: Request):
        check(f"{name}:{client_ip(request)}", limit, window_seconds)

    return Depends(dep)
