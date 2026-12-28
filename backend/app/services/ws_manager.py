from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class ConnectionManager:
    """In-memory WebSocket hub for real-time sync between the two users."""

    def __init__(self) -> None:
        self._connections: dict[int, set[WebSocket]] = defaultdict(set)
        self._roles: dict[int, str] = {}

    async def connect(self, user_id: int, role: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[user_id].add(websocket)
        self._roles[user_id] = role
        await self.broadcast(
            {
                "type": "presence.updated",
                "payload": {"online_user_ids": self.online_user_ids},
            }
        )

    async def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        conns = self._connections.get(user_id)
        if conns and websocket in conns:
            conns.remove(websocket)
            if not conns:
                self._connections.pop(user_id, None)
                self._roles.pop(user_id, None)
        await self.broadcast(
            {
                "type": "presence.updated",
                "payload": {"online_user_ids": self.online_user_ids},
            }
        )

    @property
    def online_user_ids(self) -> list[int]:
        return sorted([uid for uid, conns in self._connections.items() if conns])

    async def send_to_user(self, user_id: int, message: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self._connections.get(user_id, ())):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections[user_id].discard(ws)

    async def send_to_role(self, role: str, message: dict[str, Any]) -> None:
        for uid, user_role in list(self._roles.items()):
            if user_role == role:
                await self.send_to_user(uid, message)

    async def broadcast(self, message: dict[str, Any], exclude_user_id: int | None = None) -> None:
        for uid in list(self._connections.keys()):
            if exclude_user_id is not None and uid == exclude_user_id:
                continue
            await self.send_to_user(uid, message)


ws_manager = ConnectionManager()
