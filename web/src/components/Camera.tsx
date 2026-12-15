import { useCallback, useEffect, useState } from 'react'
import { CameraIcon, ArrowsClockwiseIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { MAX_IMAGE_BYTES } from '../lib/format'

/** Live camera capture with a file-upload fallback. Returns a JPEG blob. */
export function Camera({ facing = 'user', onShot }: { facing?: 'user' | 'environment'; onShot: (b: Blob, url: string) => void }) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [err, setErr] = useState('')
  const [shot, setShot] = useState('')
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)

  useEffect(() => {
    let s: MediaStream | null = null
    let live = true
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Camera not available in this browser. Upload a photo instead.')
      return
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 } } })
      .then((m) => {
        if (!live) { m.getTracks().forEach((t) => t.stop()); return }
        s = m
        setStream(m)
      })
      .catch(() => live && setErr('Camera blocked or unavailable. Upload a photo instead.'))
    return () => { live = false; s?.getTracks().forEach((t) => t.stop()) }
  }, [facing])

  // The <video> unmounts while a photo is shown, so re-attach the stream each time it mounts (fixes a black Retake).
  useEffect(() => {
    if (video && stream && video.srcObject !== stream) video.srcObject = stream
  }, [video, stream])
  const videoRef = useCallback((el: HTMLVideoElement | null) => setVideo(el), [])

  // free the preview URL when replaced or unmounted
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot) }, [shot])

  const take = () => {
    if (!video || !video.videoWidth) return
    const c = document.createElement('canvas')
    c.width = video.videoWidth; c.height = video.videoHeight
    const x = c.getContext('2d')!
    if (facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1) }
    x.drawImage(video, 0, 0)
    c.toBlob((b) => { if (b) { const u = URL.createObjectURL(b); setShot(u); onShot(b, u) } }, 'image/jpeg', 0.88)
  }
  const file = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return setErr('That file isn’t an image.')
    if (f.size > MAX_IMAGE_BYTES) return setErr('Image is over 8 MB. Try a smaller one.')
    setErr('')
    const u = URL.createObjectURL(f)
    setShot(u)
    onShot(f, u)
  }

  return (
    <div className="camera">
      <div className={`camera-view ${facing === 'environment' ? 'wide' : ''}`}>
        {shot ? (
          <img src={shot} alt="Your photo" />
        ) : stream ? (
          <video ref={videoRef} autoPlay playsInline muted aria-label="Camera preview" style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
        ) : (
          <span className="camera-empty"><CameraIcon size={34} weight="fill" />{err ? 'No camera' : 'Starting camera…'}</span>
        )}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="camera-actions">
        {stream && !shot && <button type="button" className="btn sm" onClick={take}><CameraIcon size={18} weight="fill" />Capture</button>}
        {shot && <button type="button" className="btn sm ghost" onClick={() => setShot('')}><ArrowsClockwiseIcon size={18} weight="fill" />Retake</button>}
        <label className="btn sm sage" style={{ cursor: 'pointer' }}>
          <UploadSimpleIcon size={18} weight="fill" />Upload
          <input type="file" accept="image/*" capture={facing} hidden onChange={(e) => { file(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
    </div>
  )
}
