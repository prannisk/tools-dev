const MAX_SAMPLE_BYTES = 2.5 * 1024 * 1024
const MAX_TEXT_LENGTH = 2500
const ALLOWED_TYPES = new Set(['audio/mpeg','audio/mp4','audio/wav','audio/x-wav','audio/webm','audio/ogg','application/octet-stream'])

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const apiKey = process.env.ELEVENLABS_API_KEY
  if (!apiKey) {
    return res.status(503).json({ error: 'Voice cloning is not configured yet. The site administrator must add ELEVENLABS_API_KEY to the Vercel project.' })
  }

  const body = req.body || {}
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (body.consent !== true) return res.status(400).json({ error: 'Voice-owner permission confirmation is required.' })
  if (!text || text.length > MAX_TEXT_LENGTH) return res.status(400).json({ error: 'Enter up to 2,500 characters of text.' })
  if (typeof body.audioBase64 !== 'string' || body.audioBase64.length > Math.ceil(MAX_SAMPLE_BYTES * 4 / 3) + 8) {
    return res.status(400).json({ error: 'Upload a voice sample smaller than 2.5 MB.' })
  }

  const mimeType = ALLOWED_TYPES.has(body.mimeType) ? body.mimeType : 'audio/mpeg'
  const fileName = typeof body.fileName === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(body.fileName)
    ? body.fileName : 'voice-sample.mp3'
  let audio
  try { audio = Buffer.from(body.audioBase64, 'base64') } catch {
    return res.status(400).json({ error: 'The uploaded voice sample is invalid.' })
  }
  if (!audio.length || audio.length > MAX_SAMPLE_BYTES) return res.status(400).json({ error: 'Upload a voice sample smaller than 2.5 MB.' })

  let voiceId = ''
  try {
    const form = new FormData()
    form.append('name', 'namma-tools-temporary-' + Date.now())
    form.append('files', new Blob([audio], { type: mimeType }), fileName)
    form.append('remove_background_noise', 'true')

    const cloneResponse = await fetch('https://api.elevenlabs.io/v1/voices/add', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey },
      body: form,
      signal: AbortSignal.timeout(45000),
    })
    const cloneData = await cloneResponse.json().catch(() => null)
    if (!cloneResponse.ok || !cloneData?.voice_id) {
      const message = cloneData?.detail?.message || cloneData?.detail || cloneData?.message
      const status = cloneResponse.status === 401 || cloneResponse.status === 403 ? 502 : cloneResponse.status === 429 ? 429 : 422
      return res.status(status).json({ error: typeof message === 'string' ? message : 'The voice provider could not create a clone. Check your sample and provider account.' })
    }
    voiceId = cloneData.voice_id

    const speechResponse = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId) + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.5, similarity_boost: 0.78, style: 0.15, use_speaker_boost: true },
      }),
      signal: AbortSignal.timeout(60000),
    })
    if (!speechResponse.ok) {
      const detail = await speechResponse.json().catch(() => null)
      const message = detail?.detail?.message || detail?.detail || detail?.message
      const status = speechResponse.status === 429 ? 429 : 422
      return res.status(status).json({ error: typeof message === 'string' ? message : 'The voice provider could not generate speech for this text.' })
    }
    const bytes = Buffer.from(await speechResponse.arrayBuffer())
    if (!bytes.length || bytes.length > 15 * 1024 * 1024) return res.status(502).json({ error: 'Generated audio was empty or exceeded the download limit.' })
    res.setHeader('Content-Type', 'audio/mpeg')
    res.setHeader('Content-Disposition', 'attachment; filename="namma-tools-voice.mp3"')
    res.setHeader('Content-Length', String(bytes.length))
    return res.status(200).send(bytes)
  } catch (error) {
    return res.status(502).json({ error: error?.name === 'TimeoutError' ? 'Voice generation timed out. Try a shorter script or sample.' : 'The voice provider is temporarily unavailable. Please try again.' })
  } finally {
    if (voiceId) {
      try {
        await fetch('https://api.elevenlabs.io/v1/voices/' + encodeURIComponent(voiceId), {
          method: 'DELETE',
          headers: { 'xi-api-key': apiKey },
          signal: AbortSignal.timeout(10000),
        })
      } catch { /* Best-effort cleanup of the temporary cloned voice. */ }
    }
  }
}
