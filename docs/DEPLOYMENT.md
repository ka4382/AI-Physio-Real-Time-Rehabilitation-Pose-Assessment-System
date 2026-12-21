# Run the local studio

Use one Python 3.11 process and a recent Chromium-based browser on the same computer. Node.js 24 LTS with npm is the recommended build environment. Node 22.13 or later in the 22.x line is also supported. Initial setup downloads Python and npm packages, the pinned MediaPipe model and, if requested, a Chromium test shell. After installation the built application needs only its local server and a browser. No API key, account registration, camera driver in Python or cloud service is required.

## Windows

Use a checkout of the studio branch. In PowerShell at its root run

```powershell
.\setup.ps1
.\start.ps1
```

The installer creates `.studio`, checks Python and package consistency, runs npm ci, verifies the vision model digest, copies the WebAssembly runtime and builds `frontend/dist`. Use `.\setup.ps1 -Dev` for Python test tools or `.\setup.ps1 -BrowserTests` to also install the browser test shell. Use `npm.cmd` for manual npm commands in PowerShell. The old root requirements file belongs to the historical application.

## Linux and macOS

Install Python 3.11 with venv support, Node and npm. On distributions that package venv separately, install the matching Python 3.11 venv package. From the checkout run

```bash
./setup.sh
./start.sh
```

`bash setup.sh` and `bash start.sh` also work when the checkout lacks execute permissions. Use `./setup.sh --dev` or `./setup.sh --browser-tests` for tests. Linux browser runners may need extra system libraries. See [testing](TESTING.md). Linux setup is exercised in CI. macOS requires a device check.

## Start, develop and rebuild

- Open [127.0.0.1:8765](http://127.0.0.1:8765) after startup. Keep the terminal open. The [health check](http://127.0.0.1:8765/api/health) should return `{"status":"ok","frontend":true,"model":true}`. Try **Try demo** for a camera-free run. Stop the server with Ctrl+C.
- For live UI edits, run the native launcher on its default port, then `npm --prefix frontend run dev` in a second terminal. Open [127.0.0.1:5173](http://127.0.0.1:5173). Vite proxies HTTP and WebSocket requests to port 8765 with the original Host. Restart Python after backend edits. The dev server serves source files and belongs on loopback.
- For a release build after setup, run `npm --prefix frontend run build` and serve with the native launcher. Rerun setup after updating lockfiles or vision assets. No Vite server or node_modules directory is needed to serve an existing dist. Do not run the Vite preview command as an API replacement.
- For an offline rehearsal, finish setup, stop internet access while keeping loopback available, start the application and reload the home page. The app still needs the local service. A local voice must be installed on the device for speech.

## Storage, migration and recovery

Default database locations are outside the repository.

| OS | Database |
|---|---|
| Windows | `%LOCALAPPDATA%\AI-Physio\studio.sqlite3` |
| Linux | `$XDG_DATA_HOME/ai-physio/studio.sqlite3`, normally `~/.local/share/ai-physio/studio.sqlite3` |
| macOS | `~/Library/Application Support/AI-Physio/studio.sqlite3` |

Use [.env.example](../.env.example) for optional settings in a root `.env`. Environment variables take precedence. Keep private paths and data out of version control.

| Variable | Behavior |
|---|---|
| PHYSIO_DB | Absolute path to a writable SQLite destination. Suppresses implicit legacy import. |
| PHYSIO_LEGACY_DB | Optional path to an existing source file to import when the destination is absent. Set an empty value to disable. |
| PHYSIO_HOST | Default 127.0.0.1. Use 0.0.0.0 only inside the loopback-published container. |
| PHYSIO_PORT | Default 8765. Allowed range 1024–65535. Match the URL to the chosen port. |
| PHYSIO_SECURE_COOKIE | Default 0 for native HTTP. Set to 1 only in an appropriate HTTPS environment. |

On first launch with defaults, a present `database/physio.db` is opened read-only and copied via SQLite backup. A populated destination gets a snapshot under `backups/` beside the database before a schema upgrade. Alembic checks the foreign-key findings before committing. The source and old backups remain independent. A missing source starts empty, and existing destinations never merge automatically. Use the original login to access eligible imported sessions. Orphans are retained without reassignment.

1. Before upgrading, close active sessions, stop the app and make a private backup. Keep the database together with any `-wal` and `-shm` sidecars. Store copies outside version control. SQLite, snapshots, exports and browser cookies are sensitive.
2. For recovery, preserve the current files. Copy a known good snapshot to a **new** writable path, set `PHYSIO_DB` to that copy, then restart. Keep the snapshot untouched. Verify health, account history and session details before resuming use.
3. For an isolated test, use a different browser profile and an explicit new destination. Browser cookies are scoped by host and path, and can be shared across ports. Never point tests at a live database. Guest cookies are the key to guest history. Register before clearing site data if continued access matters.

## Docker Compose

```bash
docker compose up --build --wait
curl -fsS http://127.0.0.1:8765/api/health
docker compose down
```

The [image](../Dockerfile) builds the client and local assets before packaging Python. [Compose](../compose.yaml) publishes only to 127.0.0.1, runs a non-root user with a read-only root filesystem and persists `/data` in a named volume. Keep the volume when stopping. It is separate from the native database. Run native and container modes one at a time on a given port.

The host browser requests the host camera. Docker needs neither a video device mapping nor access to speakers. Opening a container IP or a remote HTTP address can break permissions and same-origin checks. Use the published localhost URL. The service relies on a single in-memory lease registry. Do not scale to multiple workers, expose it to the internet or treat a guest browser profile as a multi-user security boundary.
