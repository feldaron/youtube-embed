"""Small job server around yt-dlp. Only the Worker can reach it.

POST /jobs            {"job", "videoId", "kind"}  start a download
GET  /jobs/<job>      status as JSON
GET  /jobs/<job>/file the finished file
"""
import json
import os
import re
import shutil
import signal
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

PORT = int(os.environ.get("PORT", "8080"))
TIME_LIMIT = 15 * 60
PRESETS = {"video": "mp4", "audio": "mp3"}
TYPES = {"video": "video/mp4", "audio": "audio/mpeg"}
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
JOB_PATH = re.compile(r"/jobs/([A-Za-z0-9_.-]{16,200})(/file)?")

jobs = {}
lock = threading.Lock()


def explain(output):
    text = output.lower()
    if "not a bot" in text or "http error 429" in text:
        return "blocked", "YouTube refused this request because it came from a cloud server."
    if "http error 403" in text:
        return "blocked", "YouTube refused to send the file to the cloud server."
    if "private video" in text or "video unavailable" in text:
        return "unavailable", "This video is private or unavailable."
    if "does not pass filter" in text:
        return "unavailable", "Live streams can't be downloaded."
    if "larger than max-filesize" in text:
        return "too_large", "This video is too large to download here."
    return "failed", "The download failed."


def run(job, video_id):
    command = [
        "yt-dlp", "--ignore-config", "--no-playlist", "--newline", "--no-colors",
        "-t", PRESETS[job["kind"]],
        "--max-filesize", "1G",
        "--match-filters", "!is_live",
        "--progress-template", "download:PROGRESS %(progress._percent_str)s",
        "-o", "%(title).150B [%(id)s].%(ext)s",
        "https://www.youtube.com/watch?v=" + video_id,
    ]
    tail = []
    timed_out = threading.Event()
    try:
        process = subprocess.Popen(
            command, cwd=job["dir"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, errors="replace", start_new_session=True,
        )

        def stop():
            timed_out.set()
            os.killpg(process.pid, signal.SIGKILL)

        timer = threading.Timer(TIME_LIMIT, stop)
        timer.start()
        try:
            for line in process.stdout:
                match = re.match(r"PROGRESS\s+([\d.]+)%", line)
                if match:
                    job["progress"] = float(match[1])
                else:
                    print(line, end="")
                    tail = (tail + [line])[-60:]
            code = process.wait()
        finally:
            timer.cancel()

        suffix = "." + PRESETS[job["kind"]]
        files = [f for f in Path(job["dir"]).iterdir() if f.suffix == suffix]
        if timed_out.is_set():
            job.update(code="timeout", error="The download took too long and was stopped.")
        elif code == 0 and files:
            job.update(file=files[0], status="done")
            return
        else:
            reason, message = explain("".join(tail))
            job.update(code=reason, error=message)
    except Exception as error:  # Any failure must end the job, or it blocks the next one.
        print("job error:", repr(error))
        job.update(code="failed", error="The download failed.")
    job["status"] = "error"


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)))
            job_id, video_id, kind = body["job"], body["videoId"], body["kind"]
            valid = (JOB_PATH.fullmatch("/jobs/" + job_id) and VIDEO_ID.fullmatch(video_id)
                     and kind in PRESETS)
        except (ValueError, KeyError, TypeError):
            valid = False
        if self.path != "/jobs" or not valid:
            return self.reply(400, {"error": "Invalid request."})

        with lock:
            if any(job["status"] == "running" for job in jobs.values()):
                return self.reply(409, {"code": "busy", "error": "Another download is still running. Try again shortly."})
            # Disk is small, so only the latest file is kept.
            for old in jobs.values():
                shutil.rmtree(old["dir"], ignore_errors=True)
            jobs.clear()
            job = {"kind": kind, "status": "running", "progress": 0, "dir": tempfile.mkdtemp()}
            jobs[job_id] = job
        threading.Thread(target=run, args=(job, video_id), daemon=True).start()
        self.reply(202, {"status": "running"})

    def do_GET(self):
        if self.path == "/health":
            return self.reply(200, {"ok": True})
        match = JOB_PATH.fullmatch(self.path)
        job = jobs.get(match[1]) if match else None
        if not job:
            return self.reply(404, {"code": "gone", "error": "That download has expired. Start it again."})
        if not match[2]:
            return self.reply(200, {k: job[k] for k in ("status", "progress", "code", "error") if k in job})
        if job["status"] != "done":
            return self.reply(409, {"error": "The file isn't ready."})
        try:
            source = open(job["file"], "rb")
        except OSError:
            return self.reply(404, {"code": "gone", "error": "That download has expired. Start it again."})
        with source:
            self.send_response(200)
            self.send_header("Content-Type", TYPES[job["kind"]])
            self.send_header("Content-Length", str(os.fstat(source.fileno()).st_size))
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + quote(job["file"].name, safe=""))
            self.end_headers()
            shutil.copyfileobj(source, self.wfile, 256 * 1024)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
