# Build from the repository root (the backend imports ../ai):  docker build -f backend/Dockerfile .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv

COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt "psycopg[binary]>=3.2,<4" "gunicorn>=23,<25"

COPY ai ai
COPY backend backend
RUN rm -f backend/db.sqlite3 && chmod +x backend/docker-entrypoint.sh

WORKDIR /srv/backend
EXPOSE 8000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["gunicorn", "config.wsgi", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "120"]
