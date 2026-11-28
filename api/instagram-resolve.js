const API = 'https://api.igramapi.com/v1/media'
const ALLOWED_MEDIA_HOSTS = ['cdninstagram.com', 'fbcdn.net']

function isAllowedMediaUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password &&
      ALLOWED_MEDIA_HOSTS.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))
  } catch { return false }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  const key = process.env.IGRAMAPI_KEY
  if (!key) return res.status(503).json({ error: 'Instagram downloader is not configured yet. Add IGRAMAPI_KEY in Vercel → Project Settings → Environment Variables, then redeploy.' })
  try {
    const input = typeof req.body?.url === 'string' ? req.body.url.trim() : ''
    let reel
    try { reel = new URL(input) } catch { return res.status(400).json({ error: 'Paste a valid Instagram Reel URL.' }) }
    if (reel.protocol !== 'https:' || !['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(reel.hostname) ||
      !/^\/(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/.test(reel.pathname)) {
      return res.status(400).json({ error: 'Only public Instagram Reel or video-post links are supported.' })
    }
    const upstream = await fetch(API + '?url=' + encodeURIComponent(reel.toString()), {
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      signal: AbortSignal.timeout(35000)
    })
    const payload = await upstream.json().catch(() => ({}))
    if (!upstream.ok) {
      const message = payload?.error?.message || payload?.message || (upstream.status === 429 ? 'The download provider is busy. Please wait and retry.' : 'The provider could not retrieve this Reel.')
      return res.status(upstream.status === 429 ? 429 : 422).json({ error: String(message).slice(0, 240) })
    }
    if (payload.media_type && payload.media_type !== 'video') return res.status(422).json({ error: 'This Instagram link does not contain a single video.' })
    const raw = Array.isArray(payload.formats) ? payload.formats : []
    const formats = raw.filter(item => item && typeof item.quality === 'string' && typeof item.url === 'string' &&
      !item.audio_url && isAllowedMediaUrl(item.url) &&
      (item.size_bytes == null || (Number.isFinite(Number(item.size_bytes)) && Number(item.size_bytes) <= 100 * 1024 * 1024)))
      .map((item, index) => ({ id: String(index), quality: item.quality, url: item.url, size_bytes: item.size_bytes ?? null }))
      .slice(0, 8)
    if (!formats.length) return res.status(422).json({ error: 'No supported MP4 format with a single audio/video stream was returned. This Reel may be restricted or unavailable.' })
    return res.status(200).json({
      author: typeof payload.author?.username === 'string' ? payload.author.username : undefined,
      title: typeof payload.caption === 'string' ? payload.caption.slice(0, 160) : undefined,
      formats
    })
  } catch (error) {
    const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError'
    return res.status(timeout ? 504 : 502).json({ error: timeout ? 'The provider took too long. Please retry.' : 'Could not contact the download provider. Please try again later.' })
  }
}
