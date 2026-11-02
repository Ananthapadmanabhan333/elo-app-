from typing import Any
from fastapi import WebSocket


class LiveMonitoringWebSocketManager:
    """
    Manages WebSocket connections scoped by household_id for real-time posture,
    location, fall detection, and emergency escalation streaming.
    """

    def __init__(self) -> None:
        self._connections: dict[str, list[WebSocket]] = {}

    async def connect(self, household_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(household_id, []).append(websocket)

    def disconnect(self, household_id: str, websocket: WebSocket) -> None:
        conns = self._connections.get(household_id, [])
        if websocket in conns:
            conns.remove(websocket)

    async def broadcast_to_household(self, household_id: str, event_payload: dict[str, Any]) -> None:
        conns = list(self._connections.get(household_id, []))
        stale: list[WebSocket] = []
        for ws in conns:
            try:
                await ws.send_json(event_payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(household_id, ws)


ws_manager = LiveMonitoringWebSocketManager()
