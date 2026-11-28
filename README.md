# ALLTOOLS

A unified, mobile-first toolbox for everyday digital tasks.

## Stack
- React + TypeScript + Vite
- Responsive custom CSS
- Browser-first file processing
- Vercel serverless function for streaming authorized Instagram media downloads

## Run locally
```bash
npm install
npm run dev
```

The Vite development server does not automatically run Vercel Functions. To test the Instagram download API locally, use the Vercel CLI with `vercel dev`.

## Instagram Reel downloader — important requirements
The downloader uses Meta's official Instagram API. It is intentionally limited to videos in the Instagram professional account that the user has authorized:
1. The user must have an eligible Instagram Business or Creator account.
2. The user must create/configure a Meta developer app and obtain an Instagram User access token with `instagram_business_basic`.
3. The token is entered into the browser for the current tab only. ALLTOOLS does not store it or send it to its own API.
4. The browser queries Meta for the authorized account's media and matches the Reel shortcode. The resulting Meta media URL is passed to a Vercel function that streams from approved Instagram CDN hosts.
5. Meta may omit `media_url` for licensed/copyrighted audio, flagged content, or other download restrictions. Such media cannot be downloaded through this flow.

The downloader does not scrape arbitrary public profiles, access private accounts, bypass login, or remove platform/copyright restrictions. Users must only download media they own or are authorized to use.

## Video to Audio
- Select a local video/audio file.
- Audio is decoded in the browser using Web Audio.
- Exports 16-bit PCM WAV, mono or stereo.
- Current safety limits: 80 MB source file and 45 minutes.
- Codec support depends on the browser/device. Unsupported media produces a clear error.

## Tests and build
```bash
npm test -- --run
npm run build
```

## Deployment
Import this repository into Vercel using the default Vite settings. Pushes to the production branch trigger deployment when Git integration is enabled.
