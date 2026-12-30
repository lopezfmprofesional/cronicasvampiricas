FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY app.py ./
COPY backend/ ./backend/
COPY static/ ./static/

RUN mkdir -p /app/data/backups /app/data/uploads /app/data/audio

EXPOSE 8765

VOLUME ["/app/data"]

CMD ["python3", "app.py", "--host", "0.0.0.0", "--port", "8765", "--no-browser", "--db", "/app/data/vtm_chronicles.db"]
