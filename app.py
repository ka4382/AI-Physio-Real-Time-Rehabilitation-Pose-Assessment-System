"""Native single-process launcher. Raw video never enters Python."""

import uvicorn

from backend.app.api import create_app
from backend.app.settings import Settings

if __name__ == "__main__":
    settings = Settings.load()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        access_log=False,
        proxy_headers=False,
        ws_max_size=12288,
        ws_max_queue=2,
        ws_per_message_deflate=False,
        timeout_graceful_shutdown=6,
        workers=1,
    )
