"""Native single-process launcher. Raw video never enters Python."""

import sys

import uvicorn

from backend.app.api import create_app
from backend.app.settings import Settings

if __name__ == "__main__":
    settings = Settings.load()
    print(
        f"Open AI-Physio at http://127.0.0.1:{settings.port} after startup. Press Ctrl+C to stop.",
        flush=True,
    )
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        # Windows Proactor can raise WinError 10054 on a normal browser tab close.
        # The socket-only local server fits within the Windows selector limit.
        loop="asyncio:SelectorEventLoop" if sys.platform == "win32" else "auto",
        access_log=False,
        # Uvicorn also emits the WebSocket URL (including its run ID) at INFO level.
        log_level="warning",
        proxy_headers=False,
        ws_max_size=12288,
        ws_max_queue=2,
        ws_per_message_deflate=False,
        timeout_graceful_shutdown=6,
        workers=1,
    )
