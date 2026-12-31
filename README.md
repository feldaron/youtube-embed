# YouTube Embed

A small Cloudflare Worker that turns a pasted YouTube link into a responsive embedded player.

## Features

- Loads a video immediately when a valid link is pasted
- Supports `youtube.com/watch`, `youtu.be`, Shorts, Live and embed links
- Uses YouTube's privacy-enhanced `youtube-nocookie.com` player
- **Download video** (MP4) and **Download audio** (MP3) buttons, run by yt-dlp in a Cloudflare Container and protected by a password. If the cloud download fails, the page shows a yt-dlp command to run on your own computer
- Responsive layout for desktop and mobile
- Accepts a video through the shareable `?v=VIDEO_ID` URL parameter
- Includes a restrictive Content Security Policy and other browser security headers

## Run locally

Docker must be running, because Wrangler builds the download container.

```sh
npm install
npx wrangler dev
```

Put `DOWNLOAD_PASSWORD=something` in a `.dev.vars` file to turn on downloads locally.

## Deploy

Sign in to Cloudflare, then run:

```sh
npx wrangler deploy
```

You can also connect this repository to Cloudflare Workers Builds and use `npx wrangler deploy` as the deploy command.

## Cloud downloads

Containers need the Workers Paid plan. Downloads stay off until a password is set:

```sh
npx wrangler secret put DOWNLOAD_PASSWORD
```

Use a long password, because every download uses your container allowance. One download runs at a time, files are limited to about 1 GB per stream, and nothing is stored after the container sleeps (5 minutes idle).

YouTube often refuses requests from cloud servers. The page says so when it happens. When YouTube changes break downloads, update the yt-dlp version in `container/Dockerfile`.

## Structure

- `worker/index.js` — Worker and complete embedded webpage
- `container/` — yt-dlp job server and its Dockerfile
- `wrangler.jsonc` — Cloudflare Worker configuration
