from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.services.auth import resolve_user_from_token
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["ws"])
settings = get_settings()


@router.websocket("/ws/sync")
async def websocket_sync(
    websocket: WebSocket,
    token: str | None = Query(default=None),
) -> None:
    cookie_token = websocket.cookies.get(settings.cookie_name)
    auth_token = token or cookie_token

    async with AsyncSessionLocal() as db:
        user = await resolve_user_from_token(auth_token, db)

    if not user:
        await websocket.close(code=4401)
        return

    await ws_manager.connect(user.id, user.role, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict) and data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(user.id, websocket)
    except Exception:
        await ws_manager.disconnect(user.id, websocket)
