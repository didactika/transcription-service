# syntax=docker/dockerfile:1.7

FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /engine

FROM base AS test
COPY requirements-test.txt ./
RUN pip install --no-cache-dir -r requirements-test.txt
COPY speech_engine ./speech_engine
COPY tests ./tests
CMD ["python", "-m", "pytest", "-q", "tests"]

FROM base AS runtime
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 1000 --create-home engine
COPY --chown=engine:engine speech_engine ./speech_engine
USER engine
ENV ENGINE_CACHE_DIR=/tmp/speech-engine MODEL_DIR=/models
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=600s CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('ENGINE_PORT','8090')+'/engine/v1/health').status==200 else 1)"
CMD ["python", "-m", "speech_engine"]
