import {
  BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group,
  IcosahedronGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = {
  blue: '#1a56db', deep: '#183b8c', navy: '#111f45', sky: '#8fbcff', white: '#ffffff', paper: '#fff8ee', sand: '#f3d9b1', grass: '#58b98a',
  leaf: '#2f9e6e', gold: '#ffb020', coral: '#ff6f59', wood: '#c8804a', dark: '#5a3526', ink: '#2a2f45', violet: '#7b61e8', teal: '#17a2a2',
};

const materials = new Map<string, MeshStandardMaterial>();
/** One material per look, so a whole model can be drawn in a few steps. */
export function mat(color: string, roughness = 0.62, metalness = 0) {
  const key = `${color}|${roughness}|${metalness}`;
  let m = materials.get(key);
  if (!m) materials.set(key, m = new MeshStandardMaterial({ color, roughness, metalness }));
  return m;
}

type Place = { at?: [number, number, number]; turn?: [number, number, number]; scale?: number };
export function mesh(geometry: BufferGeometry, material: Material | string, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Place = {}) {
  const m = new Mesh(geometry, typeof material === 'string' ? mat(material) : material);
  m.position.set(...at); m.rotation.set(...turn); m.scale.setScalar(scale);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w: number, h: number, d: number, color: string | Material, place?: Place, r = 0.06) =>
  mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, place);
export const plain = (w: number, h: number, d: number, color: string | Material, place?: Place) => mesh(new BoxGeometry(w, h, d), color, place);
export const cyl = (top: number, bottom: number, h: number, color: string | Material, place?: Place, sides = 40) => mesh(new CylinderGeometry(top, bottom, h, sides), color, place);
export const ball = (r: number, color: string | Material, place?: Place) => mesh(new SphereGeometry(r, 28, 20), color, place);
export const pill = (r: number, h: number, color: string | Material, place?: Place) => mesh(new CapsuleGeometry(r, h, 8, 20), color, place);
export const cone = (r: number, h: number, color: string | Material, place?: Place) => mesh(new ConeGeometry(r, h, 28), color, place);
export const ring = (r: number, tube: number, color: string | Material, place?: Place, arc = Math.PI * 2) => mesh(new TorusGeometry(r, tube, 14, 64, arc), color, place);
export const tube = (points: [number, number, number][], r: number, color: string | Material, place?: Place) =>
  mesh(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 48, r, 10), color, place);
export const slab = (shape: Shape, depth: number, color: string | Material, place?: Place, bevel = 0.05) => {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 28 });
  g.translate(0, 0, -depth / 2);
  return mesh(g, color, place);
};
export const group = (parts: Object3D[], { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Place = {}) => {
  const g = new Group();
  g.add(...parts); g.position.set(...at); g.rotation.set(...turn); g.scale.setScalar(scale);
  return g;
};

/** Joins the still parts of a model into one mesh per material. */
export function bake(source: Object3D) {
  const byMaterial = new Map<Material, BufferGeometry[]>();
  source.updateMatrixWorld(true);
  source.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as BufferGeometry;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    g.applyMatrix4(o.matrixWorld);
    const material = o.material as Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), g]);
    o.geometry.dispose();
  });
  const out = new Group();
  for (const [material, parts] of byMaterial) out.add(mesh(mergeGeometries(parts), material));
  return out;
}

/** A flat picture drawn in code, such as a laptop screen. */
export function picture(w: number, h: number, size: [number, number], draw: (g: CanvasRenderingContext2D) => void, place?: Place, clear = false) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  draw(canvas.getContext('2d')!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const m = mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map, roughness: 0.5, transparent: clear }), place);
  m.castShadow = false;
  return m;
}
export const FONT = '"Inter Variable", system-ui, sans-serif';
export function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'left', weight = 700) {
  g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y);
}
export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}

// ---- Things ----
export type Person = Group & { userData: { arms: Object3D[]; legs: Object3D[] } };
export type Look = { shirt: string; skin?: string; hair?: string; long?: boolean; pack?: string; sit?: boolean };
/** A student about 1.75 units tall, facing +z. */
export function person({ shirt, skin = '#d99a6c', hair = '#2b1d1a', long, pack, sit }: Look): Person {
  const parts: Object3D[] = [
    pill(0.25, 0.42, shirt, { at: [0, 0.92, 0] }), cyl(0.09, 0.1, 0.14, skin, { at: [0, 1.31, 0] }), ball(0.25, skin, { at: [0, 1.53, 0] }),
    mesh(new SphereGeometry(0.275, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, { at: [0, 1.56, -0.03], turn: [-0.42, 0, 0] }),
    ball(0.028, C.ink, { at: [-0.085, 1.54, 0.236] }), ball(0.028, C.ink, { at: [0.085, 1.54, 0.236] }), ring(0.065, 0.011, C.ink, { at: [0, 1.475, 0.236], turn: [-0.2, 0, Math.PI + 0.35] }, Math.PI - 0.7),
  ];
  if (long) parts.push(pill(0.2, 0.26, hair, { at: [0, 1.38, -0.13] }));
  if (pack) parts.push(box(0.4, 0.5, 0.22, pack, { at: [0, 0.98, -0.31] }, 0.09), box(0.28, 0.2, 0.08, pack, { at: [0, 0.88, -0.44] }, 0.04));
  const limb = (x: number, y: number, r: number, h: number, top: string, end: string, endR: number) => {
    const g = group([bake(group([pill(r, h, top, { at: [0, -h / 2, 0] }), ball(endR, end, { at: [0, -h - r * 0.6, 0.02] })]))]);
    g.position.set(x, y, 0);
    return g;
  };
  const arms = [limb(-0.31, 1.16, 0.075, 0.42, shirt, skin, 0.085), limb(0.31, 1.16, 0.075, 0.42, shirt, skin, 0.085)];
  arms[0].rotation.z = -0.16; arms[1].rotation.z = 0.16;
  const legs = [limb(-0.12, 0.66, 0.1, 0.48, C.ink, C.white, 0.11), limb(0.12, 0.66, 0.1, 0.48, C.ink, C.white, 0.11)];
  if (sit) legs.forEach((l) => { l.rotation.x = -1.35; });
  const g = group([bake(group(parts)), ...arms, ...legs]) as Person;
  g.userData = { arms, legs };
  return g;
}
export function walk(p: Person, phase: number, amount: number) {
  p.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(phase + i * Math.PI) * 0.55 * amount; });
  p.userData.arms.forEach((l, i) => { l.rotation.x = Math.sin(phase + (i + 1) * Math.PI) * 0.5 * amount; });
}
export const wave = (p: Person, t: number) => { p.userData.arms[1].rotation.z = 2.55 + Math.sin(t * 5) * 0.22; };

export function coin(r = 0.4) {
  const gold = mat(C.gold, 0.28, 0.45), light = mat('#ffd36b', 0.3, 0.4);
  return bake(group([
    cyl(r, r, r * 0.22, gold, { turn: [Math.PI / 2, 0, 0] }), ring(r * 0.84, r * 0.07, light, { at: [0, 0, r * 0.11] }), ring(r * 0.84, r * 0.07, light, { at: [0, 0, -r * 0.11] }),
    ...[1, -1].map((s) => slab(mark(r), r * 0.1, light, { at: [0, 0, s * r * 0.11], turn: [0, s < 0 ? Math.PI : 0, 0] }, 0.005)),
  ]));
}
/** The SkillBridge arch, stamped on coins. */
function mark(r: number) {
  const s = new Shape();
  s.absarc(0, -r * 0.24, r * 0.55, 0, Math.PI, false); s.lineTo(-r * 0.38, -r * 0.24); s.absarc(0, -r * 0.24, r * 0.38, Math.PI, 0, true); s.closePath();
  return s;
}

export function tree(scale = 1, at: [number, number, number] = [0, 0, 0]) {
  const blob = (r: number, x: number, y: number, z: number, c: string) => mesh(new IcosahedronGeometry(r, 3), c, { at: [x, y, z] });
  return group([cyl(0.09, 0.13, 0.9, C.dark, { at: [0, 0.45, 0] }, 12), blob(0.55, 0, 1.25, 0, C.leaf), blob(0.4, 0.34, 1.02, 0.12, C.grass), blob(0.38, -0.3, 1.08, -0.1, C.leaf)], { at, scale });
}

export function guitar() {
  const body = new Shape();
  body.moveTo(0, -1.05); body.bezierCurveTo(0.95, -1.05, 1, -0.2, 0.52, 0); body.bezierCurveTo(0.42, 0.12, 0.62, 0.3, 0.6, 0.55); body.bezierCurveTo(0.56, 0.95, 0.2, 0.95, 0, 0.88);
  body.bezierCurveTo(-0.2, 0.95, -0.56, 0.95, -0.6, 0.55); body.bezierCurveTo(-0.62, 0.3, -0.42, 0.12, -0.52, 0); body.bezierCurveTo(-1, -0.2, -0.95, -1.05, 0, -1.05);
  return bake(group([
    slab(body, 0.26, mat('#e58a35', 0.35), {}, 0.07), cyl(0.26, 0.26, 0.02, C.ink, { at: [0, 0.2, 0.205], turn: [Math.PI / 2, 0, 0] }), ring(0.28, 0.025, C.paper, { at: [0, 0.2, 0.205] }),
    box(0.6, 0.1, 0.06, C.dark, { at: [0, -0.42, 0.22] }), box(0.2, 1.75, 0.1, C.dark, { at: [0, 1.4, 0.19] }), box(0.34, 0.5, 0.1, C.dark, { at: [0, 2.45, 0.17], turn: [-0.15, 0, 0] }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => plain(0.2, 0.018, 0.02, C.sand, { at: [0, 0.8 + i * 0.2, 0.248] })),
    ...[-0.06, -0.02, 0.02, 0.06].map((x) => plain(0.008, 2.6, 0.008, C.white, { at: [x, 0.88, 0.262] })),
    ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => ball(0.05, C.paper, { at: [s * 0.22, 2.3 + i * 0.15, 0.15] }))),
  ]));
}

export function laptop(draw: (g: CanvasRenderingContext2D) => void) {
  const lid = group([box(2.4, 1.6, 0.09, C.ink, { at: [0, 0.8, 0] }), picture(2.2, 1.4, [1100, 700], draw, { at: [0, 0.81, 0.052] })], { at: [0, 0.06, -0.75], turn: [-0.22, 0, 0] });
  const keys = [0, 1, 2, 3].flatMap((r) => Array.from({ length: 11 }, (_, i) => plain(0.15, 0.02, 0.13, C.ink, { at: [-0.9 + i * 0.18, 0.062, -0.42 + r * 0.17] })));
  return group([bake(group([box(2.4, 0.1, 1.6, '#cfd6e6'), box(0.75, 0.012, 0.42, '#b3bdd3', { at: [0, 0.052, 0.48] }), ...keys])), lid]);
}
export function codeScreen(g: CanvasRenderingContext2D) {
  panel(g, 0, 0, 1100, 700, 0, C.navy);
  ['#ff6f59', '#ffb020', '#58b98a'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(50 + i * 38, 46, 12, 0, 7); g.fill(); });
  ([['def teach(skill):', '#8fbcff'], ['    for idea in skill:', '#ffffff'], ['        explain(idea)', '#ffd36b'], ['    return "It clicked"', '#8ee0b6'], ['', ''], ['teach(python)', '#ffffff']] as const)
    .forEach(([line, c], i) => { g.font = '600 54px ui-monospace, Consolas, monospace'; g.fillStyle = c || '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(line, 60, 150 + i * 88); });
}

export function board(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  return group([
    bake(group([box(w + 0.2, h + 0.2, 0.12, C.wood, { at: [0, h / 2 + 0.8, 0] }), box(w * 0.5, 0.06, 0.2, C.wood, { at: [0, 0.72, 0.12] }),
      ...[-1, 1].map((s) => box(0.1, h + 1.2, 0.1, C.dark, { at: [s * w * 0.42, (h + 1.2) / 2 - 0.05, -0.1], turn: [0.06, 0, 0] }))])),
    picture(w, h, [Math.round(w * 400), Math.round(h * 400)], draw, { at: [0, h / 2 + 0.8, 0.062] }),
  ]);
}
export function mathsBoard(g: CanvasRenderingContext2D) {
  const { width: w, height: h } = g.canvas;
  panel(g, 0, 0, w, h, 0, '#1d4f43');
  g.strokeStyle = '#fff8ee'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(70, h - 70); g.lineTo(w * 0.52, h - 70); g.moveTo(90, h - 50); g.lineTo(90, 90); g.stroke();
  g.strokeStyle = '#ffd36b'; g.beginPath(); g.moveTo(90, h - 80); g.bezierCurveTo(w * 0.25, h - 90, w * 0.3, 120, w * 0.5, 100); g.stroke();
  g.font = 'italic 600 88px Georgia, serif'; g.fillStyle = '#fff8ee'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('∫ 2x dx', w * 0.76, h * 0.34); g.fillText('= x² + C', w * 0.76, h * 0.6);
}

export function books(at: [number, number, number] = [0, 0, 0]) {
  return group([[C.coral, 0.1], [C.blue, -0.14], [C.gold, 0.05]].map(([c, turn], i) => group([
    box(1.1, 0.24, 0.8, c as string, {}, 0.04), box(1.06, 0.17, 0.78, C.paper, { at: [0.04, 0, 0.03] }, 0.02),
  ], { at: [0, 0.12 + i * 0.25, 0], turn: [0, turn as number, 0] })), { at });
}

export function bubble(text: string, color: string, ink: string, w = 1.7) {
  const s = new Shape(); const h = 1, r = 0.3, x = w / 2;
  s.moveTo(-x + r, 0); s.lineTo(-x + 0.4, 0); s.lineTo(-x + 0.3, -0.36); s.lineTo(-x + 0.8, 0); s.lineTo(x - r, 0); s.quadraticCurveTo(x, 0, x, r); s.lineTo(x, h - r); s.quadraticCurveTo(x, h, x - r, h);
  s.lineTo(-x + r, h); s.quadraticCurveTo(-x, h, -x, h - r); s.lineTo(-x, r); s.quadraticCurveTo(-x, 0, -x + r, 0);
  return group([slab(s, 0.16, color), picture(w * 0.9, 0.72, [Math.round(w * 360), 288], (g) => words(g, text, g.canvas.width / 2, 150, 150, ink, 'center'), { at: [0, 0.5, 0.14] }, true)]);
}

/** The bridge from the logo: a flat deck, an arch above it on each side, and hangers between. */
export function bridge(length: number, height: number) {
  const parts: Object3D[] = [], half = length / 2, n = Math.round(length * 2.4), y = (x: number) => 0.45 * (1 - (x / half) ** 2);
  for (let i = 0; i < n; i++) {
    const x = -half + (i + 0.5) * (length / n);
    parts.push(plain((length / n) * 0.9, 0.12, 1.7, i % 2 ? '#f6e3c5' : C.paper, { at: [x, y(x), 0] }));
  }
  for (const z of [-0.98, 0.98]) {
    const line = (f: (x: number) => number) => Array.from({ length: 25 }, (_, i) => { const x = -half + (i / 24) * length; return [x, f(x), z] as [number, number, number]; });
    const arch = (x: number) => Math.sqrt(Math.max(0, 1 - (x / half) ** 2)) * height;
    parts.push(tube(line(arch), 0.17, mat(C.blue, 0.35)), tube(line((x) => y(x) - 0.06), 0.15, mat(C.blue, 0.35)), tube(line((x) => y(x) + 0.62), 0.045, C.white));
    for (let i = 1; i < 10; i++) {
      const x = -half + (i / 10) * length, low = y(x), high = arch(x);
      parts.push(cyl(0.05, 0.05, high - low, C.white, { at: [x, (high + low) / 2, z] }, 12));
    }
  }
  return bake(group(parts));
}
export const deckHeight = (x: number, length: number) => 0.45 * (1 - (x / (length / 2)) ** 2) + 0.06;

/** A flat curved arrow lying on the ground. */
export function turnArrow(r: number, arc: number, color: string) {
  const end = arc;
  return bake(group([
    ring(r, 0.07, mat(color, 0.4), { turn: [-Math.PI / 2, 0, 0] }, arc),
    cone(0.22, 0.45, mat(color, 0.4), { at: [Math.cos(end + 0.1) * r, 0, -Math.sin(end + 0.1) * r], turn: [-Math.PI / 2, 0, end + 0.1] }),
  ]));
}
