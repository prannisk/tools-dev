import { useEffect, useRef, useState } from 'react'
import { PDFDocument } from 'pdf-lib'
import * as pdfjsLib from 'pdfjs-dist'
import { Download, FileImage, FilePlus2, Plus, Scissors, Trash2, Upload } from 'lucide-react'

type Props = { id: string }
const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / 1024 / 1024).toFixed(2) + ' MB'
const nammaDownloadName=(original:string)=>{const ext=original.includes('.')?original.split('.').pop()||'file':'file',d=new Date(),pad=(n:number)=>String(n).padStart(2,'0'),stamp=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;return `Namma Tools_${stamp}.${ext.toLowerCase()}`}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = nammaDownloadName(name)
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
function useFile() {
  const [file, setFile] = useState<File | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const picker = (accept: string, multiple = false) => <><input ref={input} hidden type="file" accept={accept} multiple={multiple} onChange={e => setFile(e.target.files?.[0] || null)} /><button className="upload" onClick={() => input.current?.click()}><Upload />{file ? file.name : 'Choose a file'}</button></>
  return { file, setFile, picker }
}
function ImageResizer() {
  const { file, setFile, picker } = useFile()
  const [width, setWidth] = useState('1200')
  const [height, setHeight] = useState('')
  const [format, setFormat] = useState('image/jpeg')
  const [quality, setQuality] = useState('0.88')
  const [keep, setKeep] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [dimensions, setDimensions] = useState<{w:number;h:number}|null>(null)
  const [ratio, setRatio] = useState(1)
  useEffect(() => {
    if (!file) { setDimensions(null); return }
    setMessage(''); setError(''); setDimensions(null)
    const url = URL.createObjectURL(file), image = new Image()
    image.onload = () => { setDimensions({w:image.naturalWidth,h:image.naturalHeight}); setRatio(image.naturalWidth / image.naturalHeight); URL.revokeObjectURL(url) }
    image.onerror = () => { setError('This image could not be opened.'); URL.revokeObjectURL(url) }
    image.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  const run = async () => {
    if (!file || !dimensions) return
    setBusy(true); setError(''); setMessage('')
    try {
      let w = Number(width), h = Number(height)
      if (!Number.isFinite(w) || !Number.isFinite(h) || (w <= 0 && h <= 0)) throw new Error('Enter a valid output width or height.')
      if (keep) { if (w > 0 && h > 0) { const scale = Math.min(w / dimensions.w, h / dimensions.h); w = Math.round(dimensions.w * scale); h = Math.round(dimensions.h * scale) } else if (w > 0) h = Math.round(w / ratio); else w = Math.round(h * ratio) }
      else { w = w || dimensions.w; h = h || dimensions.h }
      if (w > 8000 || h > 8000 || w * h > 32000000) throw new Error('For performance, output is limited to 8,000 px per side and 32 megapixels.')
      const url = URL.createObjectURL(file), image = new Image()
      await new Promise<void>((resolve,reject) => { image.onload=()=>resolve(); image.onerror=()=>reject(new Error('Could not decode this image.')); image.src=url })
      const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h
      const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Canvas is unavailable in this browser.')
      if(format==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h)}
      ctx.drawImage(image,0,0,w,h); URL.revokeObjectURL(url)
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not export this image.')),format,Number(quality)))
      const ext=format==='image/jpeg'?'jpg':format.split('/')[1]
      download(blob,'alltools-resized.'+ext)
      setMessage('Done · '+dimensions.w+' × '+dimensions.h+' → '+w+' × '+h+' · '+formatBytes(blob.size))
    } catch(e) { setError(e instanceof Error?e.message:'Image resizing failed.') } finally { setBusy(false) }
  }
  return <><p className="hint">Resize images locally in your browser. Maximum output: 32 megapixels.</p>{picker('image/*')}{file&&<><p className="hint">{dimensions?dimensions.w+' × '+dimensions.h+' px · '+formatBytes(file.size):'Loading image…'}</p><div className="two"><label className="field-label">Width (px)<input type="number" min="1" max="8000" value={width} onChange={e=>setWidth(e.target.value)}/></label><label className="field-label">Height (px)<input type="number" min="1" max="8000" value={height} onChange={e=>setHeight(e.target.value)} placeholder="Auto"/></label></div><label className="check-row"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/> Keep aspect ratio</label><div className="two"><label className="field-label">Output format<select value={format} onChange={e=>setFormat(e.target.value)}><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label><label className="field-label">Quality ({Math.round(Number(quality)*100)}%)<input type="range" min="0.5" max="1" step="0.01" value={quality} onChange={e=>setQuality(e.target.value)} disabled={format==='image/png'}/></label></div><button className="primary small" disabled={busy||!dimensions} onClick={run}>{busy?'Processing…':'Resize & download'} <Download size={15}/></button></>}{error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}</>
}
function ImageConverter() {
  const { file, setFile, picker } = useFile()
  const [format,setFormat]=useState('image/webp'),[quality,setQuality]=useState('0.9'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const convert=async()=>{
    if(!file)return
    setBusy(true);setError('');setMessage('')
    try{
      const url=URL.createObjectURL(file),image=new Image()
      await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('This image could not be opened.'));image.src=url})
      if(image.naturalWidth*image.naturalHeight>32000000)throw new Error('Images larger than 32 megapixels are not supported.')
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas is unavailable.')
      if(format==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}
      ctx.drawImage(image,0,0);URL.revokeObjectURL(url)
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('This format is not supported by your browser.')),format,Number(quality)))
      const ext=format==='image/jpeg'?'jpg':format.split('/')[1];download(blob,'alltools-converted.'+ext)
      setMessage('Converted successfully · '+formatBytes(blob.size)+(format==='image/jpeg'&&file.type==='image/png'?' · Transparent areas were filled white':''))
    }catch(e){setError(e instanceof Error?e.message:'Conversion failed.')}finally{setBusy(false)}
  }
  return <><p className="hint">Convert images locally. JPEG does not support transparency; transparent areas become white.</p>{picker('image/*')}{file&&<><p className="hint">{file.name} · {formatBytes(file.size)}</p><label className="field-label">Convert to<select value={format} onChange={e=>setFormat(e.target.value)}><option value="image/jpeg">JPEG (.jpg)</option><option value="image/png">PNG (.png)</option><option value="image/webp">WebP (.webp)</option></select></label><label className="field-label">Quality ({Math.round(Number(quality)*100)}%)<input type="range" min="0.5" max="1" step="0.01" value={quality} onChange={e=>setQuality(e.target.value)} disabled={format==='image/png'}/></label><button className="primary small" disabled={busy} onClick={convert}>{busy?'Converting…':'Convert & download'} <Download size={15}/></button></>}{error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}</>
}
function SplitPdf() {
  const {file,setFile,picker}=useFile()
  const [range,setRange]=useState('1-3'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const split=async()=>{
    if(!file)return
    setBusy(true);setError('');setMessage('')
    try{
      const source=await PDFDocument.load(await file.arrayBuffer()),total=source.getPageCount()
      const indexes=new Set<number>()
      for(const part of range.split(',')){
        const value=part.trim();if(!value)continue
        const match=value.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
        if(!match)throw new Error('Use page numbers or ranges, for example 1-3, 5, 8-10.')
        const start=Number(match[1]),end=Number(match[2]||match[1])
        if(start<1||end<start||end>total)throw new Error('Page range must be between 1 and '+total+'.')
        for(let page=start;page<=end;page++)indexes.add(page-1)
      }
      if(!indexes.size)throw new Error('Enter at least one page number.')
      const output=await PDFDocument.create(),pages=await output.copyPages(source,[...indexes].sort((a,b)=>a-b));pages.forEach(page=>output.addPage(page))
      const bytes=await output.save();download(new Blob([new Uint8Array(bytes).buffer as ArrayBuffer],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'-extracted.pdf')
      setMessage('Extracted '+indexes.size+' of '+total+' pages.')
    }catch(e){setError(e instanceof Error?e.message:'Could not split this PDF. Password-protected PDFs may not be supported.')}finally{setBusy(false)}
  }
  return <><p className="hint">Extract selected pages into a new PDF. Enter individual pages and ranges separated by commas.</p>{picker('.pdf,application/pdf')} {file&&<><p className="hint">{file.name} · {formatBytes(file.size)}</p><label className="field-label">Pages to extract<input value={range} onChange={e=>setRange(e.target.value)} placeholder="1-3, 5, 8-10"/></label><button className="primary small" disabled={busy} onClick={split}>{busy?'Processing…':'Extract pages'} <Scissors size={15}/></button></>}{error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}</>
}
function PdfToImage() {
  const {file,setFile,picker}=useFile()
  const [scale,setScale]=useState('1.5'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const convert=async()=>{
    if(!file)return
    setBusy(true);setError('');setMessage('')
    try{
      if(file.size>40*1024*1024)throw new Error('Choose a PDF smaller than 40 MB for browser processing.')
      const lib=pdfjsLib as any
      lib.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString()
      const pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise
      if(pdf.numPages>30)throw new Error('This free browser version supports up to 30 pages per conversion.')
      for(let n=1;n<=pdf.numPages;n++){
        setMessage('Rendering page '+n+' of '+pdf.numPages+'…')
        const page=await pdf.getPage(n),viewport=page.getViewport({scale:Number(scale)})
        if(viewport.width*viewport.height>16000000)throw new Error('A page is too large at this resolution. Choose a lower resolution.')
        const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
        const context=canvas.getContext('2d');if(!context)throw new Error('Canvas is unavailable.')
        await page.render({canvasContext:context,viewport}).promise
        const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not export page '+n+'.')),'image/png'))
        download(blob,file.name.replace(/\.pdf$/i,'')+'-page-'+n+'.png')
        canvas.width=0;canvas.height=0
      }
      setMessage('Exported '+pdf.numPages+' PNG pages. Your browser may ask how to handle multiple downloads.')
    }catch(e){setError(e instanceof Error?e.message:'Could not convert this PDF.')}finally{setBusy(false)}
  }
  return <><p className="hint">Render PDF pages as PNG images. Files are processed in your browser; multiple downloads may require browser permission.</p>{picker('.pdf,application/pdf')}{file&&<><p className="hint">{file.name} · {formatBytes(file.size)}</p><label className="field-label">Image resolution<select value={scale} onChange={e=>setScale(e.target.value)}><option value="1">Standard</option><option value="1.5">High</option><option value="2">Very high</option></select></label><button className="primary small" disabled={busy} onClick={convert}>{busy?'Converting…':'Convert pages to PNG'} <FileImage size={15}/></button></>}{error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}</>
}
type Subject={id:number;name:string;credits:string;grade:string}
function CgpaCalculator(){
  const [subjects,setSubjects]=useState<Subject[]>([{id:1,name:'Subject 1',credits:'4',grade:'10'},{id:2,name:'Subject 2',credits:'3',grade:'9'},{id:3,name:'Subject 3',credits:'3',grade:'8'}])
  const [result,setResult]=useState<{sgpa:string;credits:number;points:number}|null>(null)
  const [error,setError]=useState('')
  const add=()=>setSubjects(v=>[...v,{id:Math.max(0,...v.map(s=>s.id))+1,name:'',credits:'3',grade:'10'}])
  const update=(id:number,key:keyof Subject,value:string)=>setSubjects(v=>v.map(s=>s.id===id?{...s,[key]:value}:s))
  const calculate=()=>{
    setError('');setResult(null)
    if(!subjects.length){setError('Add at least one subject.');return}
    let credits=0,points=0
    for(const s of subjects){
      const c=Number(s.credits),g=Number(s.grade)
      if(!Number.isFinite(c)||c<=0||!Number.isFinite(g)||g<0||g>10){setError('Enter positive credits and grade points from 0 to 10.');return}
      credits+=c;points+=c*g
    }
    setResult({sgpa:(points/credits).toFixed(2),credits,points})
  }
  return <><p className="hint">Enter subjects from all completed semesters to calculate credit-weighted CGPA on a 10-point scale. Check your university's grading rules before relying on the result.</p><div className="cgpa-table"><div className="cgpa-head"><span>Subject</span><span>Credits</span><span>Grade points</span><span/></div>{subjects.map(s=><div className="cgpa-row" key={s.id}><input aria-label="Subject name" value={s.name} onChange={e=>update(s.id,'name',e.target.value)} placeholder="Subject"/><input aria-label="Credits" type="number" min="0.1" step="0.5" value={s.credits} onChange={e=>update(s.id,'credits',e.target.value)}/><input aria-label="Grade points" type="number" min="0" max="10" step="0.1" value={s.grade} onChange={e=>update(s.id,'grade',e.target.value)}/><button className="icon-btn" aria-label="Remove subject" disabled={subjects.length===1} onClick={()=>setSubjects(v=>v.filter(x=>x.id!==s.id))}><Trash2 size={15}/></button></div>)}</div><button className="secondary" onClick={add}><Plus size={15}/> Add subject</button><button className="primary small" onClick={calculate}>Calculate CGPA</button>{error&&<p className="error">{error}</p>}{result&&<div className="result"><b>CGPA: {result.sgpa} / 10</b><p>{result.credits} total credits · {result.points.toFixed(2)} weighted grade points</p></div>}</>
}
export default function PhaseOneTool({id}:Props){
  if(id==='image-resize')return <ImageResizer/>
  if(id==='image-convert')return <ImageConverter/>
  if(id==='pdf-split')return <SplitPdf/>
  if(id==='pdf-image')return <PdfToImage/>
  if(id==='cgpa')return <CgpaCalculator/>
  return null
}
