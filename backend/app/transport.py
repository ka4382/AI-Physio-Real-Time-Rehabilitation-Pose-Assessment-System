"""Session leases and bounded, same-origin request/response transport."""

import asyncio
import json
import logging
import time
from collections import deque
from uuid import UUID

from fastapi import WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from .contracts import COMMAND
from .session import Session
from .store import Problem

log = logging.getLogger("physio")


def local_origin(scope):
    host = scope.headers.get("host", "").lower()
    if host.split(":")[0] not in ("127.0.0.1", "localhost"):
        return False
    scheme = "https" if scope.url.scheme in ("https", "wss") else "http"
    return scope.headers.get("origin") == f"{scheme}://{host}"


class Limit:
    def __init__(self, count, window):
        self.hits = deque(maxlen=count)
        self.window = window

    def allowed(self):
        now = time.monotonic()
        if len(self.hits) == self.hits.maxlen and now - self.hits[0] < self.window:
            return False
        self.hits.append(now)
        return True


class Leases:
    """Used only on one ASGI event loop. SQL revision checks guard persistence too."""

    def __init__(self):
        self.connections: dict[str, tuple[str, WebSocket]] = {}

    def busy(self, owner, key=None):
        return any(owner == p and (not key or key == k) for k, (p, _) in self.connections.items())

    async def serve(self, ws: WebSocket, run_id: UUID):
        db = ws.app.state.store
        key = str(run_id)
        if not local_origin(ws):
            await ws.close(code=1008)
            return
        await ws.accept()
        owner = await run_in_threadpool(db.owner, ws.cookies)
        if not owner:
            await ws.close(code=4401)
            return
        if key in self.connections or len(self.connections) >= 16:
            await ws.close(code=4409)
            return
        self.connections[key] = (owner, ws)
        session = None
        check = checkpoint = time.monotonic()
        limit = Limit(100, 1)
        try:
            w = await run_in_threadpool(db.load, owner, key)
            session = Session(w)
            await ws.send_json(session.snapshot(time.monotonic()))
            if w.ended:
                await ws.close(code=1000)
                return
            while True:
                packet = await asyncio.wait_for(ws.receive(), timeout=180)
                if packet["type"] == "websocket.disconnect":
                    break
                raw = packet.get("text")
                if not raw or len(raw) > 12000 or not limit.allowed():
                    await ws.close(code=1008)
                    break
                try:
                    cmd = COMMAND.validate_json(raw)
                except ValidationError:
                    await ws.send_json({"kind": "error", "message": "Invalid session command."})
                    continue
                now = time.monotonic()
                if now - check > 2:
                    if await run_in_threadpool(db.owner, ws.cookies) != owner:
                        await ws.close(code=4401)
                        break
                    check = now
                snapshot = session.handle(cmd, now)
                if snapshot is None:
                    await ws.send_json({"kind": "ignored", "ack": cmd.seq})
                    continue
                if session.dirty or now - checkpoint >= 5 and session.status == "running":
                    await run_in_threadpool(db.save, owner, w)
                    checkpoint = now
                    session.dirty = False
                await ws.send_json(snapshot)
                if w.ended:
                    await ws.close(code=1000)
                    break
        except TimeoutError:
            await ws.close(code=4408)
        except Problem as exc:
            await ws.close(code=4000 + exc.status)
        except (WebSocketDisconnect, OSError):
            pass
        except Exception as exc:
            log.error(json.dumps({"event": "stream_failed", "type": type(exc).__name__}))
            await ws.close(code=1011)
        finally:
            try:
                if (
                    session
                    and not session.run.ended
                    and session.run.started
                    and session.status == "running"
                ):
                    await run_in_threadpool(db.save, owner, session.run)
            except Exception as exc:
                log.error(json.dumps({"event": "checkpoint_failed", "type": type(exc).__name__}))
            finally:
                self.connections.pop(key, None)
