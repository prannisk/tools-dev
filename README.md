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

## Instagram Reel downloader

The public-link downloader uses a third-party media API provider (IGramAPI) to resolve supported public Instagram Reel URLs. It does not use Instagram passwords, browser cookies, or Meta account tokens.

### Configure the provider
1. Create an account and obtain an API key from https://igramapi.com/.
2. In Vercel, open Project Settings → Environment Variables.
3. Add `IGRAMAPI_KEY` with the provider key for Production, Preview, and Development as needed.
4. Redeploy the project.

The key is read only by the Vercel serverless function and is never sent to the browser. The browser sends the Reel URL to `/api/instagram-resolve`; the server returns supported single-stream MP4 formats. The user selects a quality and ALLTOOLS streams the MP4 through `/api/instagram-download` so the download starts from the ALLTOOLS page.

The integration currently filters out formats that expose a separate audio stream (to avoid offering a silent MP4), allows only HTTPS media URLs from Instagram CDN domains, and enforces the existing 100 MB streaming cap. Private, deleted, age-restricted, region-restricted, login-only, unavailable, or unsupported Reels may fail. Quality/format availability is determined by the provider. Provider usage is subject to its current pricing, rate limits, acceptable-use policy and terms; review those before enabling the feature. Users must only download content they own or have permission to save and reuse. ALLTOOLS is not affiliated with Instagram or Meta.

## Additional utilities
- PDF to Word extracts selectable text into an editable DOCX; scanned/image-only PDFs require OCR and are not supported.
- Merge PDF combines selected PDFs in selection order in the browser.
- Video Compressor uses browser MediaRecorder and exports WebM; codec and audio-track support depend on the browser.
- Invoice Maker creates a print-ready invoice; use the browser print dialog to save as PDF.
- Unit Converter supports common length, weight, volume, and temperature units.
- Hashtag Helper creates keyword-based hashtag suggestions locally; review tags for relevance before publishing.
- Featured tools rotate with three slide indicators, manual navigation, and pause controls; focus and hover pause the carousel.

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
