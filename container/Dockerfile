FROM python:3.13-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

# The deno extra supplies the JavaScript runtime yt-dlp needs for YouTube.
# Bump this version when YouTube changes break downloads.
RUN pip install --no-cache-dir "yt-dlp[default,deno]==2026.12.12"

WORKDIR /app
COPY server.py .
EXPOSE 8080
CMD ["python", "-u", "server.py"]
