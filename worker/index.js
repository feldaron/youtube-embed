import { DurableObject } from "cloudflare:workers";

const page = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0b0b0d">
    <meta name="description" content="Paste a YouTube link and watch it in a clean, distraction-free player.">
    <title>YouTube Embed</title>
    <style>
      :root {
        color-scheme: dark;
        --background: #09090b;
        --panel: rgba(24, 24, 27, 0.82);
        --panel-solid: #18181b;
        --line: rgba(255, 255, 255, 0.12);
        --text: #fafafa;
        --muted: #a1a1aa;
        --accent: #ff2d2d;
        --accent-hover: #ff4545;
        --danger: #ff8f8f;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      * { box-sizing: border-box; }

      body {
        min-width: 320px;
        min-height: 100vh;
        margin: 0;
        color: var(--text);
        background:
          radial-gradient(circle at 50% -10%, rgba(255, 45, 45, 0.18), transparent 34rem),
          linear-gradient(rgba(255, 255, 255, 0.018) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255, 255, 255, 0.018) 1px, transparent 1px),
          var(--background);
        background-size: auto, 48px 48px, 48px 48px, auto;
      }

      .shell {
        width: min(100% - 2rem, 72rem);
        margin: 0 auto;
        padding: clamp(2rem, 6vw, 5rem) 0 3rem;
      }

      header {
        display: flex;
        align-items: center;
        gap: 0.8rem;
        margin-bottom: 2.25rem;
      }

      .brand-mark {
        display: grid;
        width: 2.75rem;
        height: 2.75rem;
        place-items: center;
        border-radius: 0.85rem;
        background: var(--accent);
        box-shadow: 0 0 2.5rem rgba(255, 45, 45, 0.3);
      }

      .brand-mark svg { width: 1.35rem; margin-left: 0.15rem; }

      h1 {
        margin: 0;
        font-size: clamp(1.55rem, 4vw, 2.15rem);
        letter-spacing: -0.04em;
      }

      .eyebrow {
        margin: 0 0 0.25rem;
        color: var(--muted);
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        text-transform: uppercase;
      }

      form {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.7rem;
        padding: 0.65rem;
        border: 1px solid var(--line);
        border-radius: 1.1rem;
        background: var(--panel);
        box-shadow: 0 1.5rem 5rem rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(16px);
      }

      label {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      input {
        width: 100%;
        min-width: 0;
        padding: 0.9rem 1rem;
        border: 0;
        border-radius: 0.7rem;
        outline: 0;
        color: var(--text);
        background: transparent;
        font: inherit;
        font-size: 1rem;
      }

      input::placeholder { color: #71717a; }
      input:focus-visible { box-shadow: inset 0 0 0 2px rgba(255, 45, 45, 0.72); }

      button, .youtube-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        min-height: 3rem;
        padding: 0.75rem 1.15rem;
        border: 0;
        border-radius: 0.7rem;
        color: white;
        background: var(--accent);
        font: inherit;
        font-weight: 750;
        text-decoration: none;
        cursor: pointer;
        transition: transform 160ms ease, background 160ms ease;
      }

      button:hover, .youtube-link:hover { background: var(--accent-hover); transform: translateY(-1px); }
      button:active, .youtube-link:active { transform: translateY(0); }
      button:focus-visible, .youtube-link:focus-visible { outline: 3px solid white; outline-offset: 3px; }

      .helper {
        min-height: 1.5rem;
        margin: 0.75rem 0 1rem;
        padding-left: 0.2rem;
        color: var(--muted);
        font-size: 0.9rem;
      }

      .helper.error { color: var(--danger); }

      .stage {
        position: relative;
        display: grid;
        aspect-ratio: 16 / 9;
        overflow: hidden;
        place-items: center;
        border: 1px solid var(--line);
        border-radius: clamp(1rem, 2vw, 1.4rem);
        background: #050505;
        box-shadow: 0 2rem 6rem rgba(0, 0, 0, 0.38);
      }

      .stage::before {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at center, rgba(255, 255, 255, 0.055), transparent 55%);
        content: "";
        pointer-events: none;
      }

      .empty {
        position: relative;
        display: grid;
        max-width: 26rem;
        gap: 1rem;
        justify-items: center;
        padding: 2rem;
        color: var(--muted);
        text-align: center;
      }

      .empty-icon {
        display: grid;
        width: 4.5rem;
        height: 4.5rem;
        place-items: center;
        border: 1px solid var(--line);
        border-radius: 50%;
        background: var(--panel-solid);
      }

      .empty-icon svg { width: 1.4rem; margin-left: 0.2rem; color: var(--accent); }
      .empty p { margin: 0; line-height: 1.55; }

      iframe {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        border: 0;
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        justify-content: flex-end;
        min-height: 3.75rem;
        padding-top: 0.75rem;
      }

      .youtube-link, .secondary {
        min-height: 2.75rem;
        padding: 0.65rem 0.95rem;
        border: 1px solid var(--line);
        color: var(--text);
        background: var(--panel-solid);
        font-size: 0.9rem;
      }

      .youtube-link:hover, .secondary:hover { background: #27272a; }

      .download-panel {
        margin-top: 0.75rem;
        padding: 1rem;
        border: 1px solid var(--line);
        border-radius: 0.9rem;
        background: var(--panel);
      }

      .download-panel p { margin: 0; color: var(--muted); font-size: 0.9rem; line-height: 1.55; }
      .download-panel a { color: var(--text); }

      .command {
        display: block;
        margin: 0.75rem 0;
        padding: 0.8rem 0.9rem;
        border-radius: 0.6rem;
        background: #050505;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.9rem;
        overflow-wrap: anywhere;
        user-select: all;
      }

      .password-form {
        margin-top: 0.75rem;
        padding: 0.4rem;
        border-radius: 0.8rem;
        box-shadow: none;
      }

      .save-link { margin: 0.75rem 0; }
      [hidden] { display: none !important; }

      @media (max-width: 640px) {
        .shell { width: min(100% - 1.25rem, 72rem); padding-top: 1.5rem; }
        header { margin-bottom: 1.5rem; }
        form { grid-template-columns: 1fr; }
        button, .youtube-link { width: 100%; }
        .stage { border-radius: 0.9rem; }
        .empty { font-size: 0.9rem; }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { scroll-behavior: auto !important; transition: none !important; }
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <header>
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72L19 12 8 5.14Z"/></svg>
        </div>
        <div>
          <p class="eyebrow">Clean player</p>
          <h1>YouTube Embed</h1>
        </div>
      </header>

      <form id="video-form" novalidate>
        <label for="youtube-url">YouTube link</label>
        <input id="youtube-url" name="url" type="text" inputmode="url" autocomplete="url" spellcheck="false" placeholder="Paste a YouTube link here…" autofocus>
        <button type="submit">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72L19 12 8 5.14Z"/></svg>
          Load video
        </button>
      </form>
      <p id="message" class="helper" role="status" aria-live="polite">Standard, Shorts, Live and youtu.be links are supported.</p>

      <section class="stage" id="stage" aria-label="Video player">
        <div class="empty" id="empty-state">
          <div class="empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72L19 12 8 5.14Z"/></svg>
          </div>
          <p>Your video will appear here as soon as you paste a valid YouTube link.</p>
        </div>
      </section>
      <div class="actions">
        <button class="secondary" id="download-video" type="button" aria-controls="download-panel" hidden>Download video</button>
        <button class="secondary" id="download-audio" type="button" aria-controls="download-panel" hidden>Download audio</button>
        <a class="youtube-link" id="youtube-link" href="#" target="_blank" rel="noopener noreferrer" hidden>Open on YouTube ↗</a>
      </div>
      <section class="download-panel" id="download-panel" aria-label="Download" hidden>
        <p id="download-status" role="status" aria-live="polite"></p>
        <form class="password-form" id="password-form" hidden>
          <label for="download-password">Download password</label>
          <input id="download-password" type="password" autocomplete="current-password" placeholder="Download password" required>
          <button type="submit">Continue</button>
        </form>
        <a class="youtube-link save-link" id="save-link" href="#" hidden>Save file</a>
        <div id="download-fallback" hidden>
          <code class="command" id="download-command"></code>
          <p>Needs <a href="https://github.com/yt-dlp/yt-dlp/wiki/Installation" target="_blank" rel="noopener noreferrer">yt-dlp</a> and ffmpeg on your computer.</p>
        </div>
        <p>Only download videos you own or have permission to save.</p>
      </section>
    </main>

    <script>
      const form = document.querySelector("#video-form");
      const input = document.querySelector("#youtube-url");
      const stage = document.querySelector("#stage");
      const emptyState = document.querySelector("#empty-state");
      const message = document.querySelector("#message");
      const youtubeLink = document.querySelector("#youtube-link");
      const downloadVideo = document.querySelector("#download-video");
      const downloadAudio = document.querySelector("#download-audio");
      const downloadPanel = document.querySelector("#download-panel");
      const downloadStatus = document.querySelector("#download-status");
      const downloadCommand = document.querySelector("#download-command");
      const downloadFallback = document.querySelector("#download-fallback");
      const passwordForm = document.querySelector("#password-form");
      const passwordInput = document.querySelector("#download-password");
      const saveLink = document.querySelector("#save-link");
      let currentVideoId = null;
      let pendingKind = null;
      let activeRun = 0;
      let sessionPassword = "";

      function extractVideoId(value) {
        const candidate = value.trim();
        if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;

        let parsed;
        try {
          parsed = new URL(candidate.match(/^https?:\/\//i) ? candidate : "https://" + candidate);
        } catch {
          return null;
        }

        const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
        let id = null;

        if (host === "youtu.be") {
          id = parsed.pathname.split("/").filter(Boolean)[0];
        } else if (["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) {
          if (parsed.pathname === "/watch") id = parsed.searchParams.get("v");
          if (!id) {
            const parts = parsed.pathname.split("/").filter(Boolean);
            if (["shorts", "embed", "live"].includes(parts[0])) id = parts[1];
          }
        }

        return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }

      function savedPassword(value) {
        if (value !== undefined) sessionPassword = value;
        try {
          if (value !== undefined) localStorage.setItem("downloadPassword", value);
          return sessionPassword || localStorage.getItem("downloadPassword") || "";
        } catch {
          return sessionPassword;
        }
      }

      function showPanel(text) {
        downloadStatus.textContent = text;
        passwordForm.hidden = true;
        saveLink.hidden = true;
        downloadFallback.hidden = true;
        downloadPanel.hidden = false;
      }

      function askPassword(kind, text) {
        pendingKind = kind;
        showPanel(text);
        passwordForm.hidden = false;
        passwordInput.value = "";
        passwordInput.focus();
      }

      function showFallback(kind, videoId, reason) {
        const preset = kind === "audio" ? "mp3" : "mp4";
        showPanel(reason + " You can run this in a terminal on your own computer instead:");
        downloadCommand.textContent = "yt-dlp -t " + preset + ' "https://www.youtube.com/watch?v=' + videoId + '"';
        downloadFallback.hidden = false;
        downloadPanel.scrollIntoView({ block: "nearest" });
      }

      async function startDownload(kind) {
        if (!currentVideoId) return;
        const videoId = currentVideoId;
        const password = savedPassword();
        if (!password) {
          activeRun += 1;
          askPassword(kind, "Enter the download password.");
          downloadPanel.scrollIntoView({ block: "nearest" });
          return;
        }

        const run = ++activeRun;
        showPanel("Starting the " + kind + " download. The first one can take a minute.");
        downloadPanel.scrollIntoView({ block: "nearest" });

        try {
          const response = await fetch("/api/jobs", {
            method: "POST",
            headers: { "content-type": "application/json", "x-download-password": password },
            body: JSON.stringify({ videoId, kind }),
          });
          const started = await response.json();
          if (run !== activeRun) return;
          if (response.status === 401) {
            savedPassword("");
            askPassword(kind, "That password isn’t right. Try again.");
            return;
          }
          if (response.status === 409 || response.status === 429) {
            showPanel(started.error);
            return;
          }
          if (!response.ok) {
            showFallback(kind, videoId, started.error);
            return;
          }

          const jobUrl = "/api/jobs/" + started.job;
          let misses = 0;
          while (run === activeRun) {
            await new Promise((resolve) => window.setTimeout(resolve, 2000));
            if (run !== activeRun) return;
            let job;
            try {
              const poll = await fetch(jobUrl);
              job = await poll.json();
              if (poll.status >= 500) throw new Error("server");
              misses = 0;
              if (poll.status === 404) job.status = "error";
            } catch (error) {
              misses += 1;
              if (misses > 4) throw error;
              continue;
            }
            if (run !== activeRun) return;

            if (job.status === "done") {
              showPanel("Your " + kind + " is ready. If it didn’t start saving, use the button below.");
              saveLink.href = jobUrl + "/file";
              saveLink.hidden = false;
              saveLink.click();
              return;
            }
            if (job.status === "error") {
              showFallback(kind, videoId, job.error);
              return;
            }
            const percent = Math.floor(job.progress || 0);
            downloadStatus.textContent = percent >= 100
              ? "Finishing the " + kind + " file…"
              : "Fetching the " + kind + " from YouTube… " + percent + "%";
          }
        } catch {
          if (run === activeRun) showFallback(kind, videoId, "The download service didn’t respond.");
        }
      }

      function loadVideo(rawValue) {
        const id = extractVideoId(rawValue);
        if (!id) {
          message.textContent = "That doesn’t look like a valid YouTube link. Check it and try again.";
          message.classList.add("error");
          input.setAttribute("aria-invalid", "true");
          input.focus();
          return false;
        }

        const oldFrame = stage.querySelector("iframe");
        if (oldFrame) oldFrame.remove();

        const frame = document.createElement("iframe");
        frame.src = "https://www.youtube-nocookie.com/embed/" + id + "?rel=0";
        frame.title = "YouTube video player";
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allowFullscreen = true;
        stage.appendChild(frame);

        emptyState.hidden = true;
        youtubeLink.href = "https://www.youtube.com/watch?v=" + id;
        youtubeLink.hidden = false;
        currentVideoId = id;
        downloadVideo.hidden = false;
        downloadAudio.hidden = false;
        downloadPanel.hidden = true;
        activeRun += 1;
        message.textContent = "Video ready.";
        message.classList.remove("error");
        input.removeAttribute("aria-invalid");

        const pageUrl = new URL(window.location.href);
        pageUrl.search = "";
        pageUrl.searchParams.set("v", id);
        history.replaceState(null, "", pageUrl);
        return true;
      }

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        loadVideo(input.value);
      });

      downloadVideo.addEventListener("click", () => startDownload("video"));
      downloadAudio.addEventListener("click", () => startDownload("audio"));

      passwordForm.addEventListener("submit", (event) => {
        event.preventDefault();
        savedPassword(passwordInput.value);
        startDownload(pendingKind);
      });

      input.addEventListener("paste", () => {
        window.setTimeout(() => {
          if (extractVideoId(input.value)) loadVideo(input.value);
        }, 0);
      });

      const initialVideo = new URL(window.location.href).searchParams.get("v");
      if (initialVideo && extractVideoId(initialVideo)) {
        input.value = initialVideo;
        loadVideo(initialVideo);
      }
    </script>
  </body>
</html>`;

const securityHeaders = {
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "content-type": "text/html; charset=utf-8",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

const CONTAINER_PORT = 8080;
const IDLE_MS = 5 * 60 * 1000;

// Runs yt-dlp and ffmpeg in a container; see container/.
export class Downloader extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    if (ctx.container.running) {
      ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(IDLE_MS));
    }
  }

  async fetch(request) {
    if (request.method === "POST") {
      this.starting ??= this.start().finally(() => {
        this.starting = undefined;
      });
      await this.starting;
    } else if (!this.ctx.container.running) {
      // Jobs live in the container's memory, so there is nothing to wake it for.
      return json({ error: "That download has expired. Start it again." }, 404);
    }
    return this.ctx.container.getTcpPort(CONTAINER_PORT).fetch(request);
  }

  async start() {
    const { container } = this.ctx;
    if (!container.running) {
      container.start({ image: container.images.downloader, instance: "basic", enableInternet: true });
    }
    await container.setInactivityTimeout(IDLE_MS);

    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      try {
        const response = await container.getTcpPort(CONTAINER_PORT).fetch("http://container/health", {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        // Not listening yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("The download container did not start in time");
  }
}

const encoder = new TextEncoder();

function json(body, status) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

async function sign(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Signing both sides gives equal-length values, so the comparison reveals nothing about the secret.
async function matches(secret, given, expected) {
  const [a, b] = await Promise.all([sign(secret, given), sign(secret, expected)]);
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

// One shared instance, so only one container ever runs.
function downloader(ctx) {
  return ctx.exports.Downloader.getByName("main");
}

async function startJob(request, env, ctx) {
  const { success } = await env.PASSWORD_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
  if (!success) return json({ error: "Too many attempts. Wait a minute and try again." }, 429);

  const secret = env.DOWNLOAD_PASSWORD;
  if (!(await matches(secret, request.headers.get("x-download-password") || "", secret))) {
    return json({ error: "Wrong password." }, 401);
  }

  const body = await request.json().catch(() => null);
  if (!/^[A-Za-z0-9_-]{11}$/.test(body?.videoId) || !["video", "audio"].includes(body?.kind)) {
    return json({ error: "Invalid request." }, 400);
  }

  const id = crypto.randomUUID();
  const job = id + "." + (await sign(secret, "job:" + id));
  const response = await downloader(ctx).fetch(new Request("http://container/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ job, videoId: body.videoId, kind: body.kind }),
  }));
  if (!response.ok) return json(await response.json(), response.status);
  return json({ job }, 202);
}

async function handleApi(request, env, ctx, pathname) {
  if (!env.DOWNLOAD_PASSWORD) {
    return json({ error: "Cloud downloads aren’t set up yet." }, 503);
  }

  if (pathname === "/api/jobs" && request.method === "POST") return startJob(request, env, ctx);

  // Job links carry a signature, so strangers can't wake the container.
  const match = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\.([0-9a-f]{64})(\/file)?$/);
  if (request.method !== "GET" || !match) return json({ error: "Not found." }, 404);
  const [, id, signature, file = ""] = match;
  if (!(await matches(env.DOWNLOAD_PASSWORD, signature, await sign(env.DOWNLOAD_PASSWORD, "job:" + id)))) {
    return json({ error: "Not found." }, 404);
  }

  const response = await downloader(ctx).fetch(
    new Request("http://container/jobs/" + id + "." + signature + file),
  );
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-store");
  headers.set("x-content-type-options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, ctx, url.pathname);
      } catch (error) {
        console.error("Download service error", error);
        return json({ error: "The download service is unavailable." }, 502);
      }
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {
        status: 405,
        headers: { allow: "GET, HEAD" },
      });
    }

    if (url.pathname !== "/") {
      return new Response("Not found", { status: 404 });
    }

    return new Response(request.method === "HEAD" ? null : page, {
      headers: {
        ...securityHeaders,
        "cache-control": "public, max-age=300",
      },
    });
  },
};
