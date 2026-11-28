import type { VercelRequest, VercelResponse } from '@vercel/node'

const MAX_BYTES = 100 * 1024 * 1024
const API_BASE = 'https://api.igramapi.com'

function sendError(res: VercelResponse, status: number, message: string) {
  return res.status(status).json({ error: message })
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return sendError(res, 405, 'Method not allowed.')
  const key = process.env.IGRAMAPI_KEY
  if (!key) return sendError(res, 503, 'Instagram downloader is not configured on the server. Add IGRAMAPI_KEY in Vercel Environment Variables.')

  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : ''
  let parsed: URL
  try {
    parsed = new URL(url)
    if (!['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(parsed.hostname) ||
      !/^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/.test(parsed.pathname)) throw new Error()
  } catch {
    return sendError(res, 400, 'Paste a valid public Instagram Reel link.')
  }

  try {
    const lookup = await fetch(`${API_BASE}/v1/media?${new URLSearchParams({ url: parsed.href })}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
    })
    const media = await lookup.json().catch(() => null) as any
    if (!lookup.ok) {
      const message = media?.error?.message || media?.message || 'iGram could not retrieve this Reel.'
      return sendError(res, lookup.status === 429 ? 429 : lookup.status === 402 ? 402 : 422, message)
    }
    if (media?.media_type && media.media_type !== 'video') return sendError(res, 422, 'This Instagram link does not contain a single video Reel.')

    const formats = Array.isArray(media?.formats) ? media.formats : []
    // Prefer the highest quality that already includes audio so one iGram lookup is enough.
    const format = formats.find((item: any) => typeof item?.url === 'string' && !item.audio_url)
      || formats.find((item: any) => typeof item?.url === 'string')
    const mediaUrl = format?.url || media?.video_url
    if (!mediaUrl) return sendError(res, 422, 'iGram did not return a downloadable video for this Reel.')

    const cdn = new URL(mediaUrl)
    if (cdn.protocol !== 'https:' || !/(^|\.)cdninstagram\.com$|(^|\.)fbcdn\.net$/.test(cdn.hostname)) {
      return sendError(res, 502, 'iGram returned an unexpected media host.')
    }

    const video = await fetch(cdn, { signal: AbortSignal.timeout(90000) })
    if (!video.ok) return sendError(res, 502, 'Instagram media could not be retrieved. Please try again.')
    const declared = Number(video.headers.get('content-length') || 0)
    if (declared > MAX_BYTES) return sendError(res, 413, 'This Reel is larger than the 100 MB download limit.')
    const bytes = await video.arrayBuffer()
    if (bytes.byteLength > MAX_BYTES) return sendError(res, 413, 'This Reel is larger than the 100 MB download limit.')
    const contentType = video.headers.get('content-type') || 'video/mp4'
    if (!contentType.startsWith('video/')) return sendError(res, 502, 'The returned media is not a video file.')

    const shortcode = parsed.pathname.split('/').filter(Boolean).pop() || 'instagram-reel'
    res.setHeader('Content-Type', contentType)
    res.setHeader('Content-Length', String(bytes.byteLength))
    res.setHeader('Content-Disposition', `attachment; filename="namma-tools-${shortcode}.mp4"`)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).send(Buffer.from(bytes))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to download this Reel right now.'
    return sendError(res, 502, message.includes('timeout') ? 'iGram took too long to respond. Please try again.' : 'Unable to retrieve this Reel right now. Please try again.')
  }
}
