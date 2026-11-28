const MAX_BYTES = 100 * 1024 * 1024
const ALLOWED_SUFFIXES = ['.cdninstagram.com', '.fbcdn.net', '.instagram.com']

function allowedHost(hostname) {
  const host = hostname.toLowerCase()
  return ALLOWED_SUFFIXES.some(suffix => host.endsWith(suffix)) || host === 'cdninstagram.com' || host === 'fbcdn.net'
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  try {
    const input = typeof req.body?.url === 'string' ? req.body.url : ''
    let current = new URL(input)
    if (current.protocol !== 'https:' || !allowedHost(current.hostname) || current.username || current.password) {
      return res.status(400).json({ error: 'The media URL is not an approved Instagram CDN URL.' })
    }
    let upstream
    for (let redirects = 0; redirects <= 3; redirects++) {
      upstream = await fetch(current, { redirect: 'manual', headers: { Accept: 'video/mp4,application/octet-stream;q=0.9,*/*;q=0.1' } })
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break
      const location = upstream.headers.get('location')
      if (!location || redirects === 3) return res.status(502).json({ error: 'The media host returned too many redirects.' })
      current = new URL(location, current)
      if (current.protocol !== 'https:' || !allowedHost(current.hostname) || current.username || current.password) {
        return res.status(502).json({ error: 'The media host redirected to an unapproved domain.' })
      }
    }
    if (!upstream || !upstream.ok || !upstream.body) return res.status(502).json({ error: 'Instagram media could not be fetched. The link may have expired.' })
    const lengthHeader = upstream.headers.get('content-length')
    const length = Number(lengthHeader || 0)
    if (length > MAX_BYTES) return res.status(413).json({ error: 'This video exceeds the 100 MB download limit.' })
    const type = (upstream.headers.get('content-type') || '').split(';')[0].toLowerCase()
    if (!(type.startsWith('video/') || type === 'application/octet-stream')) {
      return res.status(415).json({ error: 'The media host did not return a video file.' })
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Content-Disposition', 'attachment; filename="instagram-reel.mp4"')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (lengthHeader && length > 0) res.setHeader('Content-Length', String(length))
    // Stream the video to avoid buffering large files in a serverless function.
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
    if (!res.headersSent) return res.status(500).json({ error: 'Download failed. Please retry with a fresh Reel link.' })
    return res.destroy()
  }
}
