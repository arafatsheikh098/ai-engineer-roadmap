# Lesson: ../../../prod/docker.html
# The agent is an interactive terminal app, so run the container with -it.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY agent ./agent
COPY tests ./tests

RUN useradd --create-home appuser
USER appuser

# Run the offline tests by default with:  docker run --rm trip-agent pytest -q
CMD ["python", "-m", "agent.cli"]
