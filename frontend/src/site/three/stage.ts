import {
  ACESFilmicToneMapping, DirectionalLight, Fog, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HORIZON, world } from './world';
import { model, type ModelName } from './models';

type Point = [number, number, number];
export type Show = { root: Object3D; fov: number; views: { from: Point; to: Point }[]; tick: (time: number, progress: number) => void };
export type StageName = ModelName | 'world';
export type Stage = { go: (progress: number) => void; dispose: () => void };

/**
 * Draws a 3D show inside `host`. It only draws while on screen, stays still for people who prefer less motion,
 * and lowers its own quality on slow devices. Throws if the browser can't do 3D.
 */
export function startStage(host: HTMLElement, name: StageName, onFirstFrame: () => void, onLost: () => void): Stage {
  const wide = name === 'world';
  const renderer = new WebGLRenderer({ antialias: true, alpha: !wide, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  canvas.className = 'absolute inset-0 h-full w-full';
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const generator = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = generator.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.28;
  const show = wide ? world() : model(name);
  scene.add(show.root, new HemisphereLight('#dcebff', '#ffd9b8', 0.75));
  if (wide) scene.fog = new Fog(HORIZON, 48, 125);
  const sun = new DirectionalLight('#fff1dc', 2.9);
  sun.position.set(...(wide ? [-18, 26, 24] : [-5, 9, 7]) as Point);
  sun.castShadow = true;
  const reach = wide ? 21 : 6;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 });
  sun.shadow.mapSize.setScalar(wide ? 2048 : 1024);
  sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0004; sun.shadow.radius = 4;
  scene.add(sun);

  const camera = new PerspectiveCamera(show.fov, 1, 0.5, 300);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ratio = Math.min(window.devicePixelRatio, 1.75);
  let target = 0, progress = 0, spin = 0, pull = 0, frame = 0, visible = false, first = true, last = 0, time = 2, slow = 0, disposed = false;
  const from = new Vector3(), to = new Vector3(), a = new Vector3();

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  };
  /** Moves the scene out of the way of the words: below the headline first, then beside the cards, or above them on phones. */
  const clear = (toCards: number) => {
    const w = host.clientWidth, h = host.clientHeight, desk = w >= 1024, mix = (a: number, b: number) => a + (b - a) * toCards;
    camera.setViewOffset(w, h, desk ? -w * mix(0, 0.2) : 0, desk ? -h * mix(0.23, 0.05) : -h * mix(0.24, -0.16), w, h);
  };
  const draw = () => {
    const n = show.views.length - 1, i = Math.min(Math.floor(progress), Math.max(0, n - 1)), raw = Math.min(1, progress - i), f = raw * raw * (3 - 2 * raw);
    const here = show.views[i], next = show.views[Math.min(i + 1, n)];
    from.set(...here.from).lerp(a.set(...next.from), f); to.set(...here.to).lerp(a.set(...next.to), f);
    // Narrow screens step back so the whole scene fits.
    const back = wide ? Math.max(1, Math.min(2.1, 1.15 / camera.aspect)) : Math.max(1, 1.08 / camera.aspect);
    camera.position.copy(to).add(a.copy(from).sub(to).multiplyScalar(back));
    camera.lookAt(to);
    if (wide) { clear(progress < 1 ? f : 1); (scene.fog as Fog).near = 48 * back; (scene.fog as Fog).far = 125 * back; } else show.root.rotation.y = spin;
    show.tick(time, progress);
    renderer.render(scene, camera);
    if (first) { first = false; onFirstFrame(); }
  };
  const loop = (now: number) => {
    frame = 0;
    if (disposed) return;
    const gap = Math.min(0.1, last ? (now - last) / 1000 : 0.016);
    last = now;
    if (still.matches) { progress = target; draw(); last = 0; return; }
    time += gap;
    progress += (target - progress) * Math.min(1, gap * 5.5);
    if (Math.abs(target - progress) < 0.0005) progress = target;
    if (!held) { pull *= 0.94; spin += pull; spin += (Math.round(spin / (Math.PI * 2)) * Math.PI * 2 - spin) * 0.012; }
    draw();
    slow = gap > 0.03 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && ratio > 0.8) { slow = 0; ratio = Math.max(0.8, ratio * 0.75); resize(); }
    wake();
  };
  const wake = () => { if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(loop); };
  const sleep = () => { if (!document.hidden) { last = 0; wake(); } };

  // Drag to turn a model. Vertical swipes still scroll the page.
  let held = false, x = 0;
  const down = (e: PointerEvent) => { held = true; x = e.clientX; pull = 0; };
  const move = (e: PointerEvent) => { if (!held) return; pull = (e.clientX - x) * 0.009; spin += pull; x = e.clientX; wake(); };
  const up = () => { held = false; };
  if (!wide) {
    canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  const lost = (e: Event) => { e.preventDefault(); if (!disposed) onLost(); };
  canvas.addEventListener('webglcontextlost', lost);
  document.addEventListener('visibilitychange', sleep);
  still.addEventListener('change', wake);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; last = 0; wake(); }, { rootMargin: '100px' });
  const sized = new ResizeObserver(resize);
  host.append(canvas); seen.observe(host); sized.observe(host);

  return {
    go(p) { target = Math.min(show.views.length - 1, Math.max(0, p)); wake(); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame); seen.disconnect(); sized.disconnect();
      document.removeEventListener('visibilitychange', sleep); still.removeEventListener('change', wake);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      scene.environment?.dispose(); generator.dispose(); room.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
