import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Mic, MicOff, PhoneOff, Users, Video } from 'lucide-react'
import { Room, RoomEvent, Track } from 'livekit-client'
import type { Participant } from 'livekit-client'
import { supabase } from './lib/supabase'

type MediaItem = { id: string; track: Track; identity: string; isLocal: boolean }
type Props = { sessionId: string; sessionTitle: string; onClose: () => void }

function VideoTile({ item }: { item: MediaItem }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = videoRef.current
    if (!element || item.track.kind !== Track.Kind.Video) return
    item.track.attach(element)
    return () => { item.track.detach(element) }
  }, [item.track])
  return <div className="live-room-tile">
    <video ref={videoRef} autoPlay playsInline muted={item.isLocal} />
    <span>{item.isLocal ? 'شما' : item.identity}</span>
  </div>
}

function RemoteAudio({ track }: { track: Track }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    track.attach(element)
    return () => { track.detach(element) }
  }, [track])
  return <audio ref={audioRef} autoPlay />
}

export default function LiveClassRoom({ sessionId, sessionTitle, onClose }: Props) {
  const roomRef = useRef<Room | null>(null)
  const [room, setRoom] = useState<Room | null>(null)
  const [media, setMedia] = useState<MediaItem[]>([])
  const [connecting, setConnecting] = useState(false)
  const [connected, setConnected] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [micOn, setMicOn] = useState(false)
  const [error, setError] = useState('')
  const [participants, setParticipants] = useState(0)
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false)

  const syncMedia = useCallback((activeRoom: Room) => {
    const next: MediaItem[] = []
    const addParticipant = (participant: Participant, isLocal: boolean) => {
      participant.trackPublications.forEach(publication => {
        const track = publication.track
        if (!track) return
        next.push({ id: participant.identity + ':' + track.sid, track, identity: participant.name || participant.identity, isLocal })
      })
    }
    addParticipant(activeRoom.localParticipant, true)
    activeRoom.remoteParticipants.forEach(participant => addParticipant(participant, false))
    setMedia(next)
    setParticipants(activeRoom.remoteParticipants.size + 1)
  }, [])

  const leave = useCallback(async () => {
    const active = roomRef.current
    roomRef.current = null
    setRoom(null)
    setConnected(false)
    setMedia([])
    setParticipants(0)
    if (active) await active.disconnect()
    onClose()
  }, [onClose])

  const join = async () => {
    if (!supabase || connecting || connected) return
    setConnecting(true)
    setError('')
    try {
      const { data, error: tokenError } = await supabase.functions.invoke('education-room-token', { body: { session_id: sessionId } })
      if (tokenError) throw new Error(tokenError.message || 'دریافت مجوز ورود به کلاس ناموفق بود.')
      if (!data?.server_url || !data?.participant_token) throw new Error(data?.error || 'اطلاعات اتصال کلاس کامل نیست.')
      const activeRoom = new Room({ adaptiveStream: true, dynacast: true })
      roomRef.current = activeRoom
      activeRoom.on(RoomEvent.TrackSubscribed, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.TrackUnsubscribed, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.LocalTrackPublished, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.LocalTrackUnpublished, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.ParticipantConnected, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.ParticipantDisconnected, () => syncMedia(activeRoom))
      activeRoom.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        setAudioPlaybackBlocked(!activeRoom.canPlaybackAudio)
      })
      activeRoom.on(RoomEvent.Disconnected, () => {
        setConnected(false)
        setMedia([])
        setParticipants(0)
        setAudioPlaybackBlocked(false)
        setCameraOn(false)
        setMicOn(false)
      })
      await activeRoom.connect(data.server_url, data.participant_token)
      setRoom(activeRoom)
      setConnected(true)
      setAudioPlaybackBlocked(!activeRoom.canPlaybackAudio)
      const mediaIssues: string[] = []
      try {
        await activeRoom.localParticipant.setCameraEnabled(true)
        setCameraOn(true)
      } catch {
        setCameraOn(false)
        mediaIssues.push('دسترسی دوربین برقرار نشد؛ می‌توانید بدون تصویر در کلاس بمانید یا مجوز دوربین را بررسی کنید.')
      }
      try {
        await activeRoom.localParticipant.setMicrophoneEnabled(true)
        setMicOn(true)
      } catch {
        setMicOn(false)
        mediaIssues.push('دسترسی میکروفون برقرار نشد؛ می‌توانید کلاس را بشنوید و بعداً دوباره تلاش کنید.')
      }
      if (mediaIssues.length) setError(mediaIssues.join(' '))
      syncMedia(activeRoom)
    } catch (cause) {
      const active = roomRef.current
      roomRef.current = null
      if (active) await active.disconnect().catch(() => undefined)
      setError(cause instanceof Error ? cause.message : 'اتصال به کلاس انجام نشد.')
    } finally {
      setConnecting(false)
    }
  }

  const enableAudioPlayback = async () => {
    if (!room) return
    try {
      await room.startAudio()
      setAudioPlaybackBlocked(!room.canPlaybackAudio)
    } catch {
      setError('فعال‌سازی صدای کلاس انجام نشد؛ صدای مرورگر و مجوز پخش را بررسی کنید.')
    }
  }

  const toggleCamera = async () => {
    if (!room) return
    try { await room.localParticipant.setCameraEnabled(!cameraOn); setCameraOn(!cameraOn) }
    catch { setError('تغییر وضعیت دوربین انجام نشد؛ مجوز دوربین را بررسی کنید.') }
  }
  const toggleMic = async () => {
    if (!room) return
    try { await room.localParticipant.setMicrophoneEnabled(!micOn); setMicOn(!micOn) }
    catch { setError('تغییر وضعیت میکروفون انجام نشد؛ مجوز میکروفون را بررسی کنید.') }
  }

  useEffect(() => () => {
    const active = roomRef.current
    roomRef.current = null
    if (active) void active.disconnect()
  }, [])

  return <section className="live-room-panel" dir="rtl">
    <div className="live-room-heading">
      <div><h3><Video size={18}/> {sessionTitle}</h3><p>{connected ? 'اتصال برقرار است' : 'کلاس آنلاین'}</p></div>
      <button type="button" className="small-outline" onClick={() => void leave()}>بستن</button>
    </div>
    {!connected ? <div className="live-room-intro">
      <Video size={34}/>
      <strong>آماده ورود به کلاس هستید؟</strong>
      <p>پس از ورود، مرورگر برای استفاده از دوربین و میکروفون اجازه می‌خواهد. ضبط و ذخیره ویدئویی غیرفعال است.</p>
      <button type="button" className="primary-btn" disabled={connecting} onClick={() => void join()}>{connecting ? 'در حال اتصال…' : 'ورود به کلاس'}</button>
    </div> : <>
      <div className="live-room-toolbar">
        <span><Users size={16}/> {participants} نفر در کلاس</span>
        <div>
          <button type="button" className={cameraOn ? 'live-control' : 'live-control is-off'} onClick={() => void toggleCamera()} aria-label={cameraOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}>{cameraOn ? <Camera/> : <CameraOff/>}</button>
          <button type="button" className={micOn ? 'live-control' : 'live-control is-off'} onClick={() => void toggleMic()} aria-label={micOn ? 'خاموش کردن میکروفون' : 'روشن کردن میکروفون'}>{micOn ? <Mic/> : <MicOff/>}</button>
          <button type="button" className="live-control leave-control" onClick={() => void leave()} aria-label="خروج از کلاس"><PhoneOff/></button>
        </div>
      </div>
      {audioPlaybackBlocked && <button type="button" className="audio-playback-btn" onClick={() => void enableAudioPlayback()}>فعال‌کردن صدای کلاس</button>}      <div className="live-room-grid">
        {media.filter(item => item.track.kind === Track.Kind.Video).map(item => <VideoTile key={item.id} item={item}/>)}
        {media.filter(item => item.track.kind === Track.Kind.Audio && !item.isLocal).map(item => <RemoteAudio key={item.id} track={item.track}/>)}
        {media.filter(item => item.track.kind === Track.Kind.Video).length === 0 && <div className="live-room-empty">تصویر دوربین هنوز دریافت نشده است.</div>}
      </div>
    </>}
    {error && <div className="message error-message">{error}</div>}
    <p className="demo-note">ضبط ویدئویی کلاس‌ها در این نسخه غیرفعال است؛ کلاس زنده بدون ذخیره ویدئو برگزار می‌شود.</p>
  </section>
}
