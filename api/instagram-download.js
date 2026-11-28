const MAX_BYTES = 100 * 1024 * 1024
const API_BASE = 'https://api.igramapi.com'
const ALLOWED_SUFFIXES = ['.cdninstagram.com', '.fbcdn.net', '.instagram.com']

function allowedHost(hostname) {
  const host = hostname.toLowerCase()
  return ALLOWED_SUFFIXES.some(suffix => host.endsWith(suffix)) || host === 'cdninstagram.com' || host === 'fbcdn.net'
}
function validInstagramUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      ['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(url.hostname) &&
      /^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname) &&
      !url.username && !url.password ? url : null
  } catch { return null }
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  const apiKey = process.env.IGRAMAPI_KEY
  if (!apiKey) return res.status(503).json({ error: 'The iGram downloader is not configured on the server. Please contact the site administrator.' })
  const reelUrl = validInstagramUrl(typeof req.body?.url === 'string' ? req.body.url.trim() : '')
  if (!reelUrl) return res.status(400).json({ error: 'Paste a valid Instagram Reel URL.' })

  try {
    // One iGram lookup per Reel. Keep the API key on the server; never expose it to the browser.
    const lookup = await fetch(`${API_BASE}/v1/media?${new URLSearchParams({ url: reelUrl.href })}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
    })
    const media = await lookup.json().catch(() => null)
    if (!lookup.ok) {
      const message = media?.error?.message || media?.message || 'iGram could not retrieve this Reel.'
      const status = lookup.status === 429 ? 429 : lookup.status === 402 ? 402 : 422
      return res.status(status).json({ error: message })
    }
    if (media?.media_type && media.media_type !== 'video') {
      return res.status(422).json({ error: 'This link does not contain a video Reel.' })
    }
    const formats = Array.isArray(media?.formats) ? media.formats : []
    // Prefer a complete video+audio file. Silent video-only HD formats are not selected.
    const format = formats.find(item => typeof item?.url === 'string' && !item.audio_url)
      || formats.find(item => typeof item?.url === 'string')
    const mediaUrl = format?.url || media?.video_url
    if (!mediaUrl) return res.status(422).json({ error: 'iGram did not return a downloadable video for this Reel.' })

    let current = new URL(mediaUrl)
    if (current.protocol !== 'https:' || !allowedHost(current.hostname) || current.username || current.password) {
      return res.status(502).json({ error: 'iGram returned an unapproved media address.' })
    }
    let upstream
    for (let redirects = 0; redirects <= 3; redirects++) {
      upstream = await fetch(current, {
        redirect: 'manual',
        headers: { Accept: 'video/mp4,application/octet-stream;q=0.9,*/*;q=0.1' },
        signal: AbortSignal.timeout(90000),
      })
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break
      const location = upstream.headers.get('location')
      if (!location || redirects === 3) return res.status(502).json({ error: 'The media host returned too many redirects.' })
      current = new URL(location, current)
      if (current.protocol !== 'https:' || !allowedHost(current.hostname) || current.username || current.password) {
        return res.status(502).json({ error: 'The media host redirected to an unapproved domain.' })
      }
    }
    if (!upstream?.ok || !upstream.body) return res.status(502).json({ error: 'Instagram media could not be fetched. Please retry the Reel link.' })
    const lengthHeader = upstream.headers.get('content-length')
    if (Number(lengthHeader || 0) > MAX_BYTES) return res.status(413).json({ error: 'This Reel exceeds the 100 MB download limit.' })
    const type = (upstream.headers.get('content-type') || '').split(';')[0].toLowerCase()
    if (!(type.startsWith('video/') || type === 'application/octet-stream')) {
      return res.status(415).json({ error: 'The media host did not return a video file.' })
    }
    const shortcode = reelUrl.pathname.split('/').filter(Boolean).pop() || 'reel'
    res.statusCode = 200
    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Content-Disposition', `attachment; filename="namma-tools-${shortcode}.mp4"`)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (lengthHeader) res.setHeader('Content-Length', lengthHeader)
    const reader = upstream.body.getReader()
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_BYTES) {
        await reader.cancel().catch(() => {})
        res.destroy()
        return
      }
      if (!res.write(Buffer.from(value))) await new Promise(resolve => res.once('drain', resolve))
    }
    return res.end()
  } catch {
    if (!res.headersSent) return res.status(502).json({ error: 'iGram could not complete this download. Please try again.' })
    return res.destroy()
  }
}
