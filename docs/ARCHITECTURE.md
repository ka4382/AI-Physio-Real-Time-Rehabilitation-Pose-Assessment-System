# How AI-Physio runs

One browser tab owns a stream. A single local Python process hosts the compiled application, evaluates the exercise and writes an SQLite file. The application runs without an external API after installation.

```mermaid
flowchart LR
  subgraph Browser
    Input[Camera] --> Preview[Video element]
    Preview --> Worker[MediaPipe worker]
    Render[React and SVG] --> Local[Local speech voice]
  end
  subgraph Loopback service
    Router[FastAPI] --> Lease[Run lease]
    Lease --> Session[Session controller]
    Demo[Demo landmarks] --> Filter[Geometry and filters]
    Session --> Filter
    Filter --> Rule[Exercise evaluator]
    Rule --> Decision[Assessment event]
    Decision --> Session
    Session --> Store[(SQLite)]
    Store --> Reports[PDF, CSV and JSON]
  end
  Worker -->|Landmarks and dimensions| Lease
  Session -->|Acknowledged snapshot| Render
  Reports -->|Download| Render
```

## Why the boundaries matter

- **Camera** lives in [camera.ts](../frontend/src/vision/camera.ts). The user requests access from the exercise screen. No microphone is requested. A late permission grant is released if the page already closed. Device loss, model faults and departure release the tracks and retire the worker.
- **Inference** lives in [worker.ts](../frontend/src/vision/worker.ts). One MediaPipe Pose Landmarker Lite instance runs in video mode per camera connection. An ImageBitmap is transferred, closed after inference and never uploaded. The browser draws the preview and an SVG in the same contain-fit coordinate system. Mirroring only changes the presentation. The legacy Python OpenCV encoding loop is unnecessary in this path.
- **Flow control** lives in [stream.ts](../frontend/src/vision/stream.ts). A worker slot and a socket acknowledgement limit outstanding work. Controls have their own ordered sequence. A hidden page pauses active assessment. A timed-out connection offers a reconnect. The video can remain open while paused for an immediate return to setup. Save and exit releases it.
- **Assessment** lives in [the engine](../backend/app/engine). A monotonic clock drives the filter and state machines. The caller supplies native image dimensions and normalized landmarks. Simulated poses enter at that same boundary. No browser-supplied counter, verdict or elapsed time is trusted.
- **Persistence** lives in [store.py](../backend/app/store.py). A workout revision is updated conditionally in one transaction together with the detailed payload and the compact history summary. Reconnecting rebuilds a controller from the last checkpoint. Partially completed motion and continuous hold time restart deliberately.
- **Views** use React Router, strict TypeScript contracts, CSS variables, local fonts, Lucide icons and Recharts. Small provider state keeps preferences and the catalog. Frequently changing frame state remains in the live view. Charts and the camera session load separately. There is no cloud account service or third-party analytics.

## Run lifecycle

```mermaid
stateDiagram-v2
    [*] --> Setup
    Setup --> Countdown: Ready and Start
    Countdown --> Learning: Calibrated motion
    Countdown --> Running: Rep or timer
    Learning --> Running: Usable range
    Learning --> Paused: Range unclear
    Countdown --> Setup: Tracking loss
    Learning --> Setup: Tracking loss
    Running --> Running: Interrupt and reacquire
    Running --> Paused: Pause or tab hidden
    Paused --> Setup: Resume
    Running --> Rest: Set complete with rest
    Rest --> Setup: Skip or timeout
    Running --> Setup: Next set or confirmed switch
    Running --> Finished: Last set or End
    Finished --> [*]
```

The server also accepts End during setup, rest and pause. Reset replaces the current set after confirmation. Switch preserves the current log and replaces future plan entries. It never carries a partial repetition across exercises. Demo sessions use a separate history filter. The dashboard aggregates completed camera and eligible imported records.

## Data ownership

An opaque HttpOnly, SameSite Strict browser cookie identifies a guest or account. SQLite stores a digest of the token. Guests are tied to the browser profile. Registering upgrades that profile and preserves its work. Signing in to another account selects its separate history. The service validates owner-scoped queries and same-origin writes. Cross-tab profile changes trigger a reload. The guest token lifetime is 365 days and the signed-in token lifetime is seven days. Password verification uses Werkzeug and supports existing hashes.

[Migration](../backend/app/migrate.py) copies a legacy file on first use through SQLite backup, stages an integrity check, snapshots a populated database before upgrading and runs Alembic under an immediate transaction. The [initial revision](../backend/migrations/versions/0001_studio.py) uses the historical SQL schema and adds profiles, access tokens, workouts and indexes. Original IDs and old event totals remain intact. A foreign-key comparison rejects new inconsistencies. Existing orphan rows remain unassigned.

A single Uvicorn worker owns the in-memory socket leases. Running multiple instances against one database is unsupported. Revisions guard individual writes, not multi-process coordination. The database, exports and backups are ordinary local files. Rely on OS account permissions and disk protection. See [deployment](DEPLOYMENT.md) for data paths and recovery.

## Legacy source

The root `config.py`, `requirements.txt`, `services/`, `exercises/`, `models/`, `templates/`, `utils/` and the old database helpers are historical reference material. They are kept for reproducibility. The active entry point is [app.py](../app.py) and its dependencies live under `backend/` and `frontend/`. The baseline SQL file is still an input to the initial migration.
