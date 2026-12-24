import { api, type Signal } from './api';
import { live } from './state';

/** One straight piece of a drawing: id, from x, from y, to x, to y (all 0 to 1), colour number. */
export type Line = [string, number, number, number, number, number];
export type Peer = { id: string; userId: number; stream: MediaStream; connected: boolean; camera: boolean; mic: boolean };
type Link = Peer & { pc: RTCPeerConnection; board?: RTCDataChannel; startedAt: number };
type Media = { camera: boolean; mic: boolean };

const OFFER_TIMEOUT = 8000;

/** Connection details are sent in one message once complete, so nothing can arrive out of order. */
async function describe(pc: RTCPeerConnection) {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== 'complete') {
    await new Promise<void>((resolve) => {
      const done = () => { if (pc.iceGatheringState === 'complete') resolve(); };
      pc.addEventListener('icegatheringstatechange', done);
      setTimeout(resolve, 2500);
    });
  }
  return pc.localDescription?.sdp;
}

/**
 * A call where every browser connects straight to every other one. The server only passes on introductions.
 * Everyone says hello until they are connected; of any two people, the one with the smaller id makes the offer.
 */
export class CallRoom {
  private readonly id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  private links = new Map<string, Link>();
  private lines = new Map<string, Line>();
  private count = 0;
  private closed = false;
  private timer: ReturnType<typeof setInterval>;
  private media: Media = { camera: false, mic: false };

  constructor(
    private room: string, private me: number, private others: number, private iceServers: RTCIceServer[],
    private local: MediaStream, private on: { peers: (peers: Peer[]) => void; lines: (lines: Line[]) => void; cleared: () => void },
  ) {
    live.addEventListener('signal', this.receive);
    this.hello();
    this.timer = setInterval(() => { if ([...this.links.values()].filter((l) => l.connected).length < this.others) this.hello(); }, 5000);
  }

  private send(data: Record<string, unknown>) {
    // A lost introduction is repeated by the next hello.
    api('POST', `/rooms/${this.room}/signal`, { data: { ...data, cid: this.id } }).catch(() => {});
  }
  private hello() { this.send({ type: 'hello' }); }
  private changed() { this.on.peers([...this.links.values()].map(({ id, userId, stream, connected, camera, mic }) => ({ id, userId, stream, connected, camera, mic }))); }

  private receive = (e: Event) => {
    const { room, from, data } = (e as CustomEvent<Signal>).detail;
    const { type, cid, to, sdp } = data as { type: string; cid: string; to?: string; sdp?: string };
    if (room !== this.room || from === this.me || typeof cid !== 'string' || (to && to !== this.id)) return;
    const link = this.links.get(cid);
    if (type === 'bye') this.drop(cid);
    else if (type === 'hello' || type === 'here') {
      if (link && (link.connected || Date.now() - link.startedAt < OFFER_TIMEOUT)) return;
      if (this.me < from) this.offer(cid, from).catch(() => this.drop(cid));
      else if (type === 'hello') this.send({ type: 'here', to: cid });
    } else if (type === 'offer' && sdp) this.answer(cid, from, sdp).catch(() => this.drop(cid));
    else if (type === 'answer' && sdp && link?.pc.signalingState === 'have-local-offer') link.pc.setRemoteDescription({ type: 'answer', sdp }).catch(() => this.drop(cid));
  };

  private open(cid: string, userId: number) {
    this.drop(cid);
    // The same person reloading the page replaces their old connection.
    for (const l of this.links.values()) if (l.userId === userId && !l.connected) this.drop(l.id);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const link: Link = { id: cid, userId, pc, stream: new MediaStream(), connected: false, camera: false, mic: false, startedAt: Date.now() };
    this.links.set(cid, link);
    pc.ontrack = (e) => { link.stream.addTrack(e.track); this.changed(); };
    pc.onconnectionstatechange = () => {
      if (this.links.get(cid) !== link) return;
      if (pc.connectionState === 'failed') return this.drop(cid);
      link.connected = pc.connectionState === 'connected';
      this.changed();
    };
    this.changed();
    return link;
  }

  private async offer(cid: string, userId: number) {
    const link = this.open(cid, userId);
    this.useBoard(link, link.pc.createDataChannel('board'));
    for (const kind of ['audio', 'video'] as const) link.pc.addTransceiver(this.track(kind) ?? kind, { direction: 'sendrecv' });
    this.send({ type: 'offer', to: cid, sdp: await describe(link.pc) });
  }

  private async answer(cid: string, userId: number, sdp: string) {
    const link = this.open(cid, userId);
    link.pc.ondatachannel = (e) => this.useBoard(link, e.channel);
    await link.pc.setRemoteDescription({ type: 'offer', sdp });
    for (const t of link.pc.getTransceivers()) {
      t.direction = 'sendrecv';
      await t.sender.replaceTrack(this.track(t.receiver.track.kind) ?? null);
    }
    this.send({ type: 'answer', to: cid, sdp: await describe(link.pc) });
  }

  private track(kind: string) { return this.local.getTracks().find((t) => t.kind === kind); }

  private useBoard(link: Link, channel: RTCDataChannel) {
    link.board = channel;
    channel.onopen = () => {
      channel.send(JSON.stringify({ media: this.media }));
      const all = [...this.lines.values()];
      for (let i = 0; i < all.length; i += 200) channel.send(JSON.stringify({ lines: all.slice(i, i + 200) }));
    };
    channel.onmessage = (e) => {
      const message = JSON.parse(e.data) as { media?: Media; lines?: Line[]; clear?: boolean };
      if (message.media) { link.camera = message.media.camera === true; link.mic = message.media.mic === true; this.changed(); }
      if (message.clear) { this.lines.clear(); this.on.cleared(); }
      if (Array.isArray(message.lines)) this.on.lines(message.lines.filter((l) => this.keep(l)));
    };
  }
  private keep(line: Line) {
    if (!Array.isArray(line) || typeof line[0] !== 'string' || !line.slice(1, 6).every(Number.isFinite) || this.lines.has(line[0]) || this.lines.size > 50000) return false;
    this.lines.set(line[0], line);
    return true;
  }
  private broadcast(message: object) {
    for (const l of this.links.values()) if (l.board?.readyState === 'open') l.board.send(JSON.stringify(message));
  }

  draw(points: [number, number, number, number], colour: number) {
    const line: Line = [`${this.id}.${this.count++}`, ...points, colour];
    if (!this.keep(line)) return;
    this.on.lines([line]);
    this.broadcast({ lines: [line] });
  }
  allLines() { return [...this.lines.values()]; }
  clear() { this.lines.clear(); this.on.cleared(); this.broadcast({ clear: true }); }

  setMedia(media: Media) { this.media = media; this.broadcast({ media }); }
  /** Swaps the camera for a shared screen, or back. */
  async showVideo(track: MediaStreamTrack | null) {
    for (const old of this.local.getVideoTracks()) this.local.removeTrack(old);
    if (track) this.local.addTrack(track);
    await Promise.all([...this.links.values()].flatMap((l) => l.pc.getTransceivers().filter((t) => t.receiver.track.kind === 'video').map((t) => t.sender.replaceTrack(track))));
  }

  private drop(cid: string) {
    const link = this.links.get(cid);
    if (!link) return;
    this.links.delete(cid);
    link.pc.close();
    if (!this.closed) this.changed();
  }
  close() {
    this.closed = true;
    clearInterval(this.timer);
    live.removeEventListener('signal', this.receive);
    this.send({ type: 'bye' });
    for (const cid of [...this.links.keys()]) this.drop(cid);
  }
}
