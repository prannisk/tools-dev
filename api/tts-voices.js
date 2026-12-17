export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.MURF_API_KEY) return res.status(503).json({ error: 'Murf is not configured yet. Add MURF_API_KEY in Vercel project environment variables.' });
  try {
    const upstream = await fetch('https://api.murf.ai/v1/speech/voices?model=gen3', {
      headers: { 'api-key': process.env.MURF_API_KEY }
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json({ error: data?.message || 'Murf voice lookup failed.' });
    const voices = (Array.isArray(data) ? data : data.voices || [])
      .filter(v => (v.locale || '').toLowerCase().startsWith('ta-in') ||
        Object.keys(v.supportedLocales || {}).some(k => k.toLowerCase().startsWith('ta-in')))
      .map(v => ({ voiceId: v.voiceId, displayName: v.displayName || v.name || v.voiceId, locale: v.locale || 'ta-IN' }))
      .filter(v => v.voiceId);
    return res.status(200).json({ voices });
  } catch {
    return res.status(502).json({ error: 'Could not connect to Murf. Please try again.' });
  }
}
