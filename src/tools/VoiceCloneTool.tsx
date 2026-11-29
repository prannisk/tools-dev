import { useRef, useState } from 'react'
import { Download, Mic, Upload, Volume2 } from 'lucide-react'

const MAX_SAMPLE_BYTES = 2.5 * 1024 * 1024

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export default function VoiceCloneTool() {
  const input = useRef<HTMLInputElement>(null)
  const [sample, setSample] = useState<File | null>(null)
  const [script, setScript] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)

  const clearAudio = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl('')
    setAudioBlob(null)
  }

  const generate = async () => {
    setError('')
    clearAudio()
    if (!sample) return setError('Upload a clear voice sample first.')
    if (sample.size > MAX_SAMPLE_BYTES) return setError('Keep the voice sample under 2.5 MB.')
    if (!script.trim()) return setError('Enter the new words you want spoken.')
    if (script.trim().length > 2500) return setError('Keep the script under 2,500 characters.')
    if (!consent) return setError('Confirm that this is your voice or you have the speaker’s explicit permission.')
    setBusy(true)
    try {
      const audioBase64 = toBase64(await sample.arrayBuffer())
      const response = await fetch('/api/voice-clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          fileName: sample.name.replace(/[^a-zA-Z0-9._-]/g, '_'),
          mimeType: sample.type || 'audio/mpeg',
          text: script.trim(),
          consent: true,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || 'Voice generation failed. Please try again.')
      }
      const blob = await response.blob()
      if (!blob.size || !blob.type.includes('audio')) throw new Error('The voice service returned an invalid audio file.')
      const url = URL.createObjectURL(blob)
      setAudioBlob(blob)
      setAudioUrl(url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate speech.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="voice-clone-tool">
    <div className="notice"><Mic size={17}/><span><b>Same voice. New words.</b><br/>Create speech from a voice sample and your own script. Tamil and English are supported by the multilingual voice model.</span></div>
    <label className="field-label">1. Upload a voice sample</label>
    <input ref={input} hidden type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/webm,audio/ogg,.mp3,.m4a,.wav,.webm,.ogg" onChange={e=>{setSample(e.target.files?.[0]||null);setError('');clearAudio()}}/>
    <button className="upload" onClick={()=>input.current?.click()} disabled={busy}><Upload size={17}/>{sample ? sample.name : 'Choose MP3, WAV, M4A, OGG or WebM'}</button>
    <p className="hint">{sample ? (sample.size/1024/1024).toFixed(2)+' MB · '+(sample.type||'Audio file') : 'Use 10–30 seconds of clean speech, with one speaker and minimal background noise. Maximum 2.5 MB.'}</p>
    <label className="field-label">2. Enter the new words</label>
    <textarea rows={6} value={script} maxLength={2500} onChange={e=>{setScript(e.target.value);clearAudio()}} placeholder="Type what you want the same voice to say… தமிழ் அல்லது English"/>
    <p className="hint">{script.length}/2,500 characters</p>
    <label className="check-row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I own this voice or have the speaker’s explicit permission to create this voice clone.</label>
    <button className="primary small" disabled={busy||!sample||!script.trim()||!consent} onClick={generate}>{busy?'Creating your voice…':'Generate speech'} <Volume2 size={16}/></button>
    {busy&&<p className="hint">Uploading the sample and generating speech. This can take a little while.</p>}
    {error&&<p className="error">{error}</p>}
    {audioUrl&&<div className="result"><b>Your generated speech</b><audio controls src={audioUrl} style={{width:'100%',marginTop:12}}/><button className="secondary" onClick={()=>{const a=document.createElement('a');a.href=audioUrl;a.download='namma-tools-voice.mp3';a.click()}}><Download size={15}/> Download MP3</button></div>}
    <p className="hint">Privacy: the sample is sent securely to the configured voice provider for generation. The temporary cloned voice is deleted after the request. Do not upload another person’s voice without permission. This feature requires a server-side ElevenLabs API key; provider usage may be paid.</p>
  </div>
}
