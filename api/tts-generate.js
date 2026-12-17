export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { provider, text, voice, style, format = 'MP3' } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Enter text to generate speech.' });
  if (text.length > 3000) return res.status(413).json({ error: 'Text is limited to 3,000 characters per generation.' });
  try {
    if (provider === 'murf') {
      if (!process.env.MURF_API_KEY) return res.status(503).json({ error: 'Murf is not configured. Add MURF_API_KEY in Vercel.' });
      if (!voice || typeof voice !== 'string') return res.status(400).json({ error: 'Choose a Murf Tamil voice.' });
      const upstream = await fetch('https://api.murf.ai/v1/speech/generate', {
        method: 'POST',
        headers: { 'api-key': process.env.MURF_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), voiceId: voice, locale: 'ta-IN', modelVersion: 'GEN3', format: format === 'WAV' ? 'WAV' : 'MP3', encodeAsBase64: true })
      });
      const data = await upstream.json();
      if (!upstream.ok) return res.status(upstream.status).json({ error: data?.message || data?.error || 'Murf speech generation failed.' });
      if (data.encodedAudio) {
        const audio = Buffer.from(data.encodedAudio, 'base64');
        res.setHeader('Content-Type', format === 'WAV' ? 'audio/wav' : 'audio/mpeg');
        res.setHeader('Content-Disposition', 'attachment; filename="namma-tools-tts.' + (format === 'WAV' ? 'wav' : 'mp3') + '"');
        return res.status(200).send(audio);
      }
      if (data.audioFile) {
        const file = await fetch(data.audioFile);
        if (!file.ok) throw new Error('Could not retrieve generated Murf audio.');
        res.setHeader('Content-Type', format === 'WAV' ? 'audio/wav' : 'audio/mpeg');
        return res.status(200).send(Buffer.from(await file.arrayBuffer()));
      }
      return res.status(502).json({ error: 'Murf returned no audio. Check the selected voice and API access.' });
    }
    if (provider === 'gemini') {
      if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'Google Gemini is not configured. Add GEMINI_API_KEY in Vercel.' });
      const allowed = new Set(['Kore','Puck','Charon','Zephyr','Fenrir','Aoede','Leda','Orus','Schedar','Achird','Vindemiatrix','Sadachbia']);
      const voiceName = allowed.has(voice) ? voice : 'Kore';
      const model = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
      const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(process.env.GEMINI_API_KEY), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: text.trim(), speech_metadata: { style: typeof style === 'string' ? style.slice(0, 200) : 'natural Tamil narration' } }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: voiceName } } }
        })
      });
      const data = await upstream.json();
      if (!upstream.ok) return res.status(upstream.status).json({ error: data?.error?.message || 'Google Gemini speech generation failed.' });
      const part = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
      if (!part) return res.status(502).json({ error: 'Gemini returned no audio. Check model access and API billing.' });
      const audio = Buffer.from(part.inlineData.data, 'base64');
      const mime = part.inlineData.mimeType || 'audio/L16;rate=24000';
      if (mime.includes('wav')) {
        res.setHeader('Content-Type', 'audio/wav');
        return res.status(200).send(audio);
      }
      // Gemini commonly returns raw 24 kHz PCM. Wrap it as a valid WAV file.
      const sampleRate = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
      const wavHeader = Buffer.alloc(44);
      wavHeader.write('RIFF', 0); wavHeader.writeUInt32LE(36 + audio.length, 4); wavHeader.write('WAVE', 8);
      wavHeader.write('fmt ', 12); wavHeader.writeUInt32LE(16, 16); wavHeader.writeUInt16LE(1, 20);
      wavHeader.writeUInt16LE(1, 22); wavHeader.writeUInt32LE(sampleRate, 24);
      wavHeader.writeUInt32LE(sampleRate * 2, 28); wavHeader.writeUInt16LE(2, 32); wavHeader.writeUInt16LE(16, 34);
      wavHeader.write('data', 36); wavHeader.writeUInt32LE(audio.length, 40);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Disposition', 'attachment; filename="namma-tools-gemini-tts.wav"');
      return res.status(200).send(Buffer.concat([wavHeader, audio]));
    }
    return res.status(400).json({ error: 'Choose Murf or Google Gemini.' });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'Speech generation failed.' });
  }
}
