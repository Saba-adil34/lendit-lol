import { useEffect, useRef, useState } from 'react'
import { CameraIcon, ArrowsClockwiseIcon, UploadSimpleIcon } from '@phosphor-icons/react'

/** Live camera capture with a file-upload fallback. Returns a JPEG blob. */
export function Camera({ facing = 'user', onShot }: { facing?: 'user' | 'environment'; onShot: (b: Blob, url: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [err, setErr] = useState('')
  const [shot, setShot] = useState('')

  useEffect(() => {
    let s: MediaStream | null = null
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 } } })
      .then((m) => { s = m; setStream(m); if (video.current) video.current.srcObject = m })
      .catch(() => setErr('Camera unavailable. Upload a photo instead.'))
    return () => s?.getTracks().forEach((t) => t.stop())
  }, [facing])

  const take = () => {
    const v = video.current!
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    const x = c.getContext('2d')!
    if (facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1) }
    x.drawImage(v, 0, 0)
    c.toBlob((b) => { if (b) { const u = URL.createObjectURL(b); setShot(u); onShot(b, u) } }, 'image/jpeg', 0.88)
  }
  const file = (f?: File) => { if (f) { const u = URL.createObjectURL(f); setShot(u); onShot(f, u) } }

  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
      <div style={{ width: 240, height: 240, borderRadius: '50%', overflow: 'hidden', border: '6px solid #1E4D3A', background: '#ECE4D3', position: 'relative' }}>
        {shot ? (
          <img src={shot} alt="Captured" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <video ref={video} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
        )}
      </div>
      {err && <p className="err">{err}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {stream && !shot && <button type="button" className="btn sm" onClick={take}><CameraIcon size={18} weight="fill" />Capture</button>}
        {shot && <button type="button" className="btn sm ghost" onClick={() => setShot('')}><ArrowsClockwiseIcon size={18} weight="fill" />Retake</button>}
        <label className="btn sm sage" style={{ cursor: 'pointer' }}>
          <UploadSimpleIcon size={18} weight="fill" />Upload
          <input type="file" accept="image/*" capture={facing} hidden onChange={(e) => file(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  )
}
