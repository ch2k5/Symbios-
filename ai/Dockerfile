# The AI service. Build from the repository root:  docker build -f ai/Dockerfile .
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv
RUN pip install "numpy>=2" "scipy>=1.13" "fastapi>=0.115,<1" "uvicorn[standard]>=0.30,<1"
COPY ai ai
EXPOSE 8100
CMD ["uvicorn", "ai.service.app:app", "--host", "0.0.0.0", "--port", "8100", "--workers", "2"]
