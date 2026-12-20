import logging

from anyio import from_thread
from fastapi import WebSocket
from fastapi.encoders import jsonable_encoder

log = logging.getLogger("ws")


class ConnectionManager:
    """Tracks authenticated sockets per conversation. Payloads are built per-viewer so
    sender identity is never leaked to the wrong side."""

    def __init__(self) -> None:
        self.rooms: dict[int, list[tuple[int, WebSocket]]] = {}

    def join(self, conversation_id: int, user_id: int, ws: WebSocket) -> None:
        self.rooms.setdefault(conversation_id, []).append((user_id, ws))

    def leave(self, conversation_id: int, ws: WebSocket) -> None:
        conns = [c for c in self.rooms.get(conversation_id, []) if c[1] is not ws]
        if conns:
            self.rooms[conversation_id] = conns
        else:
            self.rooms.pop(conversation_id, None)

    async def send_to_user(self, conversation_id: int, user_id: int, payload: dict, exclude: WebSocket | None = None) -> None:
        for uid, ws in list(self.rooms.get(conversation_id, [])):
            if uid == user_id and ws is not exclude:
                try:
                    await ws.send_json(jsonable_encoder(payload))
                except Exception:  # dead socket; cleaned up by its own receive loop
                    log.debug("failed sending to a socket")

    async def fanout(self, conversation_id: int, per_user: dict[int, dict], exclude: WebSocket | None = None) -> None:
        for uid, payload in per_user.items():
            await self.send_to_user(conversation_id, uid, payload, exclude)

    def push_from_thread(self, conversation_id: int, per_user: dict[int, dict]) -> None:
        """For sync REST handlers running in the threadpool."""
        try:
            from_thread.run(self.fanout, conversation_id, per_user)
        except RuntimeError:
            pass  # no running loop (e.g. called outside a request)


manager = ConnectionManager()
