const API_VERSION = 'v27.0'
const GRAPH_BASE = 'https://graph.instagram.com'

export function extractInstagramShortcode(input: string): string {
  let url: URL
  try { url = new URL(input.trim()) } catch { throw new Error('Paste a valid Instagram Reel link.') }
  if (url.protocol !== 'https:' || !['instagram.com', 'www.instagram.com'].includes(url.hostname)) {
    throw new Error('Only HTTPS links from instagram.com are supported.')
  }
  const match = url.pathname.match(/^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/)
  if (!match) throw new Error('This link does not look like an Instagram Reel or post link.')
  return match[1]
}

type MetaMedia = { id: string; media_type?: string; media_url?: string; permalink?: string; caption?: string; timestamp?: string }

async function metaGet(url: URL, token: string): Promise<any> {
  url.searchParams.set('access_token', token)
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.error) {
    const code = payload?.error?.code
    if (code === 190) throw new Error('Your Meta access token is invalid or expired. Generate a fresh token and try again.')
    if (code === 10 || code === 200) throw new Error('Meta denied access. Check that your token has instagram_business_basic permission and belongs to an eligible professional account.')
    throw new Error(payload?.error?.message || 'Meta could not verify this account or media link.')
  }
  return payload
}

/** Finds a Reel only inside the currently authenticated Instagram professional account. */
export async function findOwnedInstagramVideo(shortcode: string, tokenInput: string): Promise<MetaMedia & { media_url: string }> {
  const token = tokenInput.trim()
  if (!token || token.length < 20) throw new Error('Paste a valid Instagram access token from Meta.')
  const me = await metaGet(new URL(GRAPH_BASE + '/' + API_VERSION + '/me?fields=id,username'), token)
  const userId = me.user_id || me.id
  if (!userId) throw new Error('Meta did not return an Instagram account ID for this token.')
  let next: URL | null = new URL(GRAPH_BASE + '/' + API_VERSION + '/' + encodeURIComponent(userId) + '/media')
  next.searchParams.set('fields', 'id,media_type,media_url,permalink,caption,timestamp')
  next.searchParams.set('limit', '100')
  // A bounded scan avoids unbounded API requests and token exposure in logs.
  for (let page = 0; next && page < 5; page++) {
    const payload = await metaGet(next, token)
    const media: MetaMedia[] = Array.isArray(payload.data) ? payload.data : []
    const found = media.find(item => {
      if (!item.permalink) return false
      try { return extractInstagramShortcode(item.permalink) === shortcode } catch { return false }
    })
    if (found) {
      if (found.media_type !== 'VIDEO') throw new Error('This Instagram post is not a downloadable video.')
      if (!found.media_url) throw new Error('Instagram did not provide a video file. The Reel may contain licensed/copyrighted audio or its download is restricted.')
      return { ...found, media_url: found.media_url }
    }
    const nextUrl = payload?.paging?.next
    if (!nextUrl) break
    const parsed = new URL(nextUrl)
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'graph.instagram.com') throw new Error('Meta returned an unexpected pagination URL.')
    next = parsed
  }
  throw new Error('That Reel was not found in the Instagram account connected to this access token. This tool supports media owned by the authorized account.')
}
