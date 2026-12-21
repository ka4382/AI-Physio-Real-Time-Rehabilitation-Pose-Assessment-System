FROM node:24-bookworm-slim AS packages
WORKDIR /work/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM python:3.11-slim-bookworm AS assets
WORKDIR /work
COPY scripts/assets.py scripts/assets.py
COPY --from=packages /work/frontend/node_modules/@mediapipe/tasks-vision/wasm frontend/node_modules/@mediapipe/tasks-vision/wasm
RUN python scripts/assets.py

FROM packages AS web
COPY frontend/tsconfig.json frontend/index.html frontend/vite.config.ts ./
COPY frontend/src/ src/
COPY frontend/public/mark.svg frontend/public/sample-squat.png public/
COPY --from=assets /work/frontend/public/vision public/vision
RUN npm run build

FROM python:3.11-slim-bookworm
WORKDIR /opt/physio
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PHYSIO_HOST=0.0.0.0 PHYSIO_DB=/data/studio.sqlite3
COPY backend/requirements.txt backend/requirements.txt
RUN python -m pip install --no-cache-dir -r backend/requirements.txt && python -m pip check \
    && useradd --create-home --uid 10001 studio && mkdir -p /data && chown studio:studio /data
COPY backend/__init__.py backend/
COPY backend/app/ backend/app/
COPY backend/migrations/ backend/migrations/
COPY database/schema.sql database/schema.sql
COPY app.py ./
COPY --from=web /work/frontend/dist frontend/dist
USER studio
EXPOSE 8765
HEALTHCHECK --interval=20s --timeout=5s --start-period=15s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/api/health', timeout=3)"]
CMD ["python", "app.py"]
