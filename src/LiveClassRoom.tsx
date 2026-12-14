import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Camera, CameraOff, Grid2X2, Mic, MicOff, PhoneOff, Users, Video } from 'lucide-react'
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
  const [viewMode, setViewMode] = useState<'spotlight' | 'gallery'>('spotlight')
  const [focusedVideoId, setFocusedVideoId] = useState<string | null>(null)
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [attendanceBusy, setAttendanceBusy] = useState(false)
  const [attendanceNotice, setAttendanceNotice] = useState('')
  const [attendanceError, setAttendanceError] = useState('')

  const registerAttendance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || attendanceBusy) return
    setAttendanceBusy(true); setAttendanceError(''); setAttendanceNotice('')
    const { data, error } = await supabase.rpc('education_register_session_attendance', { p_session_id: sessionId, p_phone_number: phoneNumber.trim() })
    if (error) setAttendanceError(error.message.includes('09xxxxxxxxx') ? error.message : 'ثبت حضور انجام نشد: ' + error.message)
    else setAttendanceNotice(data === 'already_registered' ? 'حضور شما قبلاً برای این جلسه ثبت شده است.' : 'حضور شما برای این جلسه ثبت شد.')
    setAttendanceBusy(false)
  }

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
    <form onSubmit={registerAttendance} className="admin-vendor-pending" style={{margin:'14px 0',padding:16}}>
      <strong>ثبت حضور در این جلسه</strong>
      <p className="demo-note">شماره موبایل خودتان را وارد کنید؛ حضور به حساب کاربری واردشده متصل می‌شود.</p>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <input aria-label="شماره موبایل" inputMode="numeric" autoComplete="tel" dir="ltr" required maxLength={11} pattern="09[0-9]{9}" value={phoneNumber} onChange={e=>setPhoneNumber(e.target.value.replace(/[^0-9]/g,''))} placeholder="09xxxxxxxxx" style={{flex:'1 1 190px',minWidth:0}} />
        <button type="submit" className="primary-btn" disabled={attendanceBusy || !/^09[0-9]{9}$/.test(phoneNumber)}>{attendanceBusy?'در حال ثبت…':'ثبت حضور'}</button>
      </div>
      {attendanceNotice && <p className="message success-message" role="status">{attendanceNotice}</p>}
      {attendanceError && <p className="message error-message" role="alert">{attendanceError}</p>}
      <small className="demo-note">بدون کد پیامک؛ بنابراین مالکیت شماره تلفن تأیید نمی‌شود.</small>
    </form>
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
      {audioPlaybackBlocked && <button type="button" className="audio-playback-btn" onClick={() => void enableAudioPlayback()}>فعال‌کردن صدای کلاس</button>}
      <div className="live-room-viewbar">
        <div>
          <strong>نمایش کلاس</strong>
          <small>{viewMode === 'spotlight' ? 'نمایش متمرکز؛ تصویر دیگران در اولویت است' : 'نمایش همه تصاویر در کنار هم'}</small>
        </div>
        <button type="button" className="live-view-toggle" onClick={() => setViewMode(current => current === 'spotlight' ? 'gallery' : 'spotlight')} aria-pressed={viewMode === 'gallery'}>
          <Grid2X2 size={16}/>{viewMode === 'spotlight' ? 'نمایش همه' : 'نمایش متمرکز'}
        </button>
      </div>
      {(() => {
        const videos = media.filter(item => item.track.kind === Track.Kind.Video)
        const remoteVideos = videos.filter(item => !item.isLocal)
        const localVideo = videos.find(item => item.isLocal)
        const focused = remoteVideos.find(item => item.id === focusedVideoId) || remoteVideos[0] || localVideo
        const thumbnails = videos.filter(item => item.id !== focused?.id)
        return viewMode === 'gallery' ? <div className="live-room-grid">
          {videos.map(item => <VideoTile key={item.id} item={item}/>)}
          {videos.length === 0 && <div className="live-room-empty">هنوز تصویر دوربین کسی دریافت نشده است.</div>}
        </div> : <div className="live-room-stage">
          {focused ? <div className="live-room-featured">
            <VideoTile item={focused}/>
            <span className="live-room-featured-caption">{focused.isLocal ? 'پیش‌نمایش تصویر شما' : 'تصویر شرکت‌کننده انتخاب‌شده'}</span>
          </div> : <div className="live-room-empty">هنوز تصویر دوربین کسی دریافت نشده است.</div>}
          {thumbnails.length > 0 && <div className="live-room-participant-strip" aria-label="تصاویر سایر شرکت‌کنندگان">
            {thumbnails.map(item => <button type="button" key={item.id} className={focusedVideoId === item.id ? 'live-room-thumb is-selected' : 'live-room-thumb'} onClick={() => setFocusedVideoId(item.id)} aria-pressed={focusedVideoId === item.id}>
              <VideoTile item={item}/>
            </button>)}
          </div>}
          {remoteVideos.length === 0 && <p className="live-room-stage-note">فعلاً فقط تصویر خودتان در کلاس موجود است. با ورود مربی یا سایر شرکت‌کنندگان، تصویر آن‌ها اینجا نمایش داده می‌شود.</p>}
        </div>
      })()}
      {media.filter(item => item.track.kind === Track.Kind.Audio && !item.isLocal).map(item => <RemoteAudio key={item.id} track={item.track}/>)}
    </>}
    {error && <div className="message error-message">{error}</div>}
    <p className="demo-note">ضبط ویدئویی کلاس‌ها در این نسخه غیرفعال است؛ کلاس زنده بدون ذخیره ویدئو برگزار می‌شود.</p>
  </section>
}
