import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Mic, MicOff, MonitorUp, PenLine, PhoneOff, Video, VideoOff } from 'lucide-react';
import { api, errorText } from '../api';
import { useTitle } from '../state';
import { Avatar, ErrorNote, Loading } from '../ui';
import { CallRoom, type Peer } from '../call';
import { Whiteboard, type Board } from '../Whiteboard';

type Info = { title: string; startsAt: number; minutes: number; me: number; people: { id: number; name: string; photo: string | null }[]; iceServers: RTCIceServer[] };

/** Asks for camera and microphone, and carries on with whatever is allowed. */
async function getMedia() {
  for (const wish of [{ audio: true, video: { width: 960, height: 540 } }, { audio: true }, { video: true }]) {
    try { return await navigator.mediaDevices.getUserMedia(wish); } catch { /* try with less */ }
  }
  return new MediaStream();
}

export default function Call() {
  const { room = '' } = useParams();
  const [info, setInfo] = useState<Info | null>(null);
  const [media, setMedia] = useState<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  useTitle(info ? `Call: ${info.title}` : 'Call');
  useEffect(() => {
    let current = true;
    setInfo(null);
    setError('');
    api<Info>('GET', `/rooms/${encodeURIComponent(room)}`).then((i) => { if (current) setInfo(i); }, (err) => { if (current) setError(errorText(err)); });
    return () => { current = false; };
  }, [room]);
  // Turn the camera light off when leaving the page.
  useEffect(() => () => media?.getTracks().forEach((t) => t.stop()), [media]);

  if (info && media) return <InCall room={room} info={info} local={media} />;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4 py-10 text-white [&_:focus-visible]:outline-white">
      {!info && !error ? <Loading /> : (
        <main className="w-full max-w-md rounded-xl bg-gray-900 p-8 text-center">
          <h1 className="text-2xl font-semibold">{info?.title ?? 'This call is not available'}</h1>
          {info ? (
            <>
              <p className="mt-2 text-gray-300">With {info.people.filter((p) => p.id !== info.me).map((p) => p.name).join(', ')}</p>
              <p className="mt-4 text-sm leading-6 text-gray-300">Your browser will ask for your camera and microphone. Video goes straight between the people in the call. SkillBridge doesn't record it.</p>
              <button className="btn-primary mt-6 w-full" disabled={joining} onClick={async () => { setJoining(true); setMedia(await getMedia()); }}>{joining ? 'Starting…' : 'Join call'}</button>
            </>
          ) : <div className="mt-4 text-left"><ErrorNote>{error}</ErrorNote></div>}
          <Link to="/sessions" className="mt-5 inline-block text-sm font-semibold text-gray-200 hover:underline">Back to sessions</Link>
        </main>
      )}
    </div>
  );
}

function InCall({ room: roomId, info, local }: { room: string; info: Info; local: MediaStream }) {
  const navigate = useNavigate();
  const [room, setRoom] = useState<CallRoom | null>(null);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [mic, setMic] = useState(local.getAudioTracks().length > 0);
  const [camera, setCamera] = useState(local.getVideoTracks().length > 0);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [note, setNote] = useState('');
  const [cameraTrack] = useState(() => local.getVideoTracks()[0] ?? null);
  const [hasMic] = useState(() => local.getAudioTracks().length > 0);
  const board = useRef<Board | null>(null);
  const others = info.people.filter((p) => p.id !== info.me);
  const count = others.length;

  useEffect(() => {
    const created = new CallRoom(roomId, info.me, count, info.iceServers, local, {
      peers: setPeers,
      lines: (lines) => { if (lines.length) { board.current?.lines(lines); setDrawing(true); } },
      cleared: () => board.current?.clear(),
    });
    setRoom(created);
    return () => created.close();
  }, [roomId, info, count, local]);
  useEffect(() => { room?.setMedia({ mic, camera: camera || Boolean(screen) }); }, [room, mic, camera, screen]);
  useEffect(() => () => screen?.getTracks().forEach((t) => t.stop()), [screen]);

  const toggleMic = () => { local.getAudioTracks().forEach((t) => { t.enabled = !mic; }); setMic(!mic); };
  const toggleCamera = () => { if (cameraTrack) cameraTrack.enabled = !camera; setCamera(!camera); };
  const stopScreen = () => { setScreen(null); room?.showVideo(cameraTrack); };
  const share = async () => {
    if (screen) return stopScreen();
    setNote('');
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); } catch { return; }
    const [track] = stream.getVideoTracks();
    track.onended = stopScreen;
    setScreen(stream);
    try { await room?.showVideo(track); } catch { setNote("Your screen couldn't be shared. Try again."); stopScreen(); }
  };

  const waiting = others.filter((p) => !peers.some((l) => l.userId === p.id && l.connected));
  return (
    <div className="flex min-h-screen flex-col bg-gray-950 text-white [&_:focus-visible]:outline-white">
      <header className="px-4 py-3 sm:px-6"><h1 className="text-lg font-semibold">{info.title}</h1>
        <p role="status" className="text-sm text-gray-300">{waiting.length ? `Waiting for ${waiting.map((p) => p.name).join(', ')}` : 'Everyone is here'}</p>
      </header>
      <main className={`mx-auto grid w-full flex-1 content-start gap-4 px-4 pb-28 sm:px-6 ${drawing ? 'max-w-[90rem] lg:grid-cols-[1fr_18rem]' : 'max-w-6xl'}`}>
        {drawing && room && <Whiteboard room={room} board={board} />}
        <ul className={`grid content-start gap-3 ${drawing ? 'grid-cols-2 lg:grid-cols-1' : 'sm:grid-cols-2'}`}>
          {peers.map((p) => <Tile key={p.id} photo={info.people.find((x) => x.id === p.userId)?.photo} name={info.people.find((x) => x.id === p.userId)?.name ?? 'Member'} stream={p.stream} video={p.camera} mic={p.mic} note={p.connected ? '' : 'Connecting…'} />)}
          <Tile name="You" photo={info.people.find((p) => p.id === info.me)?.photo} stream={screen ?? local} video={camera || Boolean(screen)} mic={mic} muted mirror={!screen} />
        </ul>
      </main>
      <div className="fixed inset-x-0 bottom-0 bg-gray-950/95 px-4 py-4">
        {!hasMic && <p className="mb-3 text-center text-sm text-amber-200">We can't use your microphone. Allow it in your browser, then rejoin.</p>}
        {note && <p role="alert" className="mb-3 text-center text-sm text-amber-200">{note}</p>}
        <div className="flex justify-center gap-2 sm:gap-3">
          <Control label={mic ? 'Mute' : 'Unmute'} off={!mic} disabled={!hasMic} onClick={toggleMic}>{mic ? <Mic /> : <MicOff />}</Control>
          <Control label={camera ? 'Turn camera off' : 'Turn camera on'} off={!camera} disabled={!cameraTrack || Boolean(screen)} onClick={toggleCamera}>{camera ? <Video /> : <VideoOff />}</Control>
          {'getDisplayMedia' in (navigator.mediaDevices ?? {}) && <Control label={screen ? 'Stop sharing' : 'Share your screen'} on={Boolean(screen)} onClick={share}><MonitorUp /></Control>}
          <Control label={drawing ? 'Hide whiteboard' : 'Whiteboard'} on={drawing} onClick={() => setDrawing(!drawing)}><PenLine /></Control>
          <button type="button" className="btn min-h-12 bg-red-700 px-5 text-white hover:bg-red-600" onClick={() => navigate('/sessions')}><PhoneOff aria-hidden className="h-5 w-5" />Leave</button>
        </div>
      </div>
    </div>
  );
}

function Control({ label, on, off, disabled, onClick, children }: { label: string; on?: boolean; off?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className={`flex h-12 w-12 items-center justify-center rounded-full disabled:opacity-40 ${on ? 'bg-brand-600' : off ? 'bg-gray-600' : 'bg-gray-800 hover:bg-gray-700'}`}>{children}</button>;
}

function Tile({ name, photo, stream, video, mic, muted, mirror, note }: { name: string; photo?: string | null; stream: MediaStream; video: boolean; mic: boolean; muted?: boolean; mirror?: boolean; note?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; }, [stream]);
  return (
    <li className="relative aspect-video overflow-hidden rounded-xl bg-gray-900">
      <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full object-contain ${video ? '' : 'invisible'} ${mirror ? '-scale-x-100' : ''}`} />
      {!video && <span className="absolute inset-0 flex items-center justify-center"><Avatar name={name} photo={photo} size="lg" /></span>}
      <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md bg-black/70 px-2 py-1 text-xs font-medium">{!mic && <MicOff aria-label="Muted" className="h-3.5 w-3.5" />}{name}{note && `, ${note}`}</span>
    </li>
  );
}
