import { Group, Shape, type Object3D } from 'three';
import { C, bake, board, books, box, bridge, bubble, codeScreen, coin, cone, cyl, deckHeight, group, guitar, laptop, mat, mathsBoard, panel, person, picture, ring, slab, tree, tube, turnArrow, walk, wave, words, type Look } from './kit';
import type { Show } from './stage';

const LOOKS: Look[] = [
  { shirt: C.coral, pack: C.blue, long: true }, { shirt: C.gold, skin: '#8d5a3b', hair: '#17110f' }, { shirt: C.violet, skin: '#f0bd95', hair: '#6b3a1f', long: true }, { shirt: C.teal, skin: '#c98658', pack: C.coral },
];
const at = <T extends Object3D>(o: T, x: number, y: number, z: number, turn = 0) => { o.position.set(x, y, z); o.rotation.y = turn; return o; };
const base = (r = 3, color = C.grass) => bake(group([cyl(r, r + 0.08, 0.3, color, { at: [0, -0.15, 0] }, 72), cyl(r + 0.25, r + 0.3, 0.2, C.sand, { at: [0, -0.34, 0] }, 72)]));
type Parts = { parts: Object3D[]; tick?: (t: number) => void; from?: [number, number, number]; to?: [number, number, number] };
const bob = (o: Object3D, t: number, y: number, size = 0.1, speed = 1.3) => { o.position.y = y + Math.sin(t * speed) * size; };

const MODELS = {
  matching(): Parts {
    const a = at(person(LOOKS[0]), -1.2, 0, 0, 1.2), b = at(person(LOOKS[1]), 1.2, 0, 0, -1.2);
    const there = turnArrow(2, 2.5, C.blue), back = turnArrow(2, 2.5, C.gold); there.position.y = back.position.y = 0.12;
    const code = laptop(codeScreen); code.scale.setScalar(0.52); const music = guitar(); music.scale.setScalar(0.42);
    return { parts: [base(2.7), a, b, there, back, code, music], tick(t) {
      there.rotation.y = -0.35 + Math.sin(t * 0.8) * 0.12; back.rotation.y = there.rotation.y + Math.PI;
      code.position.set(-1.35, 2.35 + Math.sin(t) * 0.08, 0); code.rotation.y = 0.35; music.position.set(1.35, 2.75 + Math.sin(t + 1) * 0.08, 0); music.rotation.set(0, -0.3, -0.25);
      wave(a, t); wave(b, t + 0.5);
    } };
  },
  circles(): Parts {
    const people = LOOKS.map((l, i) => { const f = (i / 4) * Math.PI * 2 + 0.78; return at(person(l), Math.cos(f) * 1.75, 0, Math.sin(f) * 1.75, -f + Math.PI / 2 + Math.PI); });
    const arrows = new Group(); for (let i = 0; i < 4; i++) { const a = turnArrow(2.55, 1.05, i % 2 ? C.gold : C.blue); a.rotation.y = i * Math.PI / 2; arrows.add(a); }
    arrows.position.y = 0.12; const c = coin(0.55);
    return { parts: [base(3.1), ...people, arrows, c], from: [0, 7.2, 10.5], tick(t) { arrows.rotation.y = t * 0.35; c.rotation.y = t * 1.4; bob(c, t, 1.35); people.forEach((p, i) => { p.userData.arms[0].rotation.x = -0.5 + Math.sin(t * 1.5 + i) * 0.25; p.userData.arms[1].rotation.x = -0.5 - Math.sin(t * 1.5 + i) * 0.25; }); } };
  },
  instant(): Parts {
    const s = new Shape(); s.moveTo(0.25, 1.5); s.lineTo(-0.8, -0.15); s.lineTo(-0.08, -0.15); s.lineTo(-0.35, -1.5); s.lineTo(0.85, 0.35); s.lineTo(0.1, 0.35); s.closePath();
    const bolt = slab(s, 0.34, mat(C.gold, 0.3, 0.2), {}, 0.09), who = at(person(LOOKS[2]), -1.45, 0, 0.5, 0.4), helper = at(person(LOOKS[3]), 1.55, 0, 0.4, -0.4);
    const waves = [0, 1, 2].map(() => { const r = ring(1, 0.05, mat(C.blue, 0.4), { turn: [-Math.PI / 2, 0, 0] }); return r; });
    return { parts: [base(2.8), bolt, who, helper, ...waves], tick(t) {
      bob(bolt, t, 2.15, 0.12); bolt.rotation.y = Math.sin(t * 0.7) * 0.5; wave(who, t); helper.userData.arms[0].rotation.z = -1.3;
      waves.forEach((r, i) => { const f = (t * 0.3 + i / 3) % 1; r.scale.set(0.5 + f * 2, 0.5 + f * 2, 1 - f * 0.8); r.position.y = 0.03; });
    } };
  },
  classes(): Parts {
    const teacher = at(person(LOOKS[0]), -1.75, 0, -0.75, 0.6), wall = at(board(2.7, 1.5, mathsBoard), 0.35, 0, -1.5, 0);
    const learners = [LOOKS[1], LOOKS[2], LOOKS[3], { shirt: C.blue, skin: '#e2a77c', hair: '#3a2418' }].map((l, i) => {
      const p = at(person({ ...l, sit: true, pack: undefined }), -1.35 + i * 0.95, 0.02, 1.15 + Math.abs(i - 1.5) * -0.25, Math.PI + (i - 1.5) * 0.18); return p;
    });
    const stools = learners.map((p) => bake(group([cyl(0.3, 0.3, 0.08, C.wood, { at: [p.position.x, 0.56, p.position.z] }), cyl(0.06, 0.06, 0.52, C.dark, { at: [p.position.x, 0.28, p.position.z] }), cyl(0.2, 0.22, 0.05, C.dark, { at: [p.position.x, 0.03, p.position.z] })])));
    return { parts: [base(3), wall, teacher, ...learners, ...stools], from: [3.4, 4.8, 10], tick(t) { teacher.userData.arms[1].rotation.z = 1.75 + Math.sin(t * 1.6) * 0.15; wave(learners[2], t); } };
  },
  video(): Parts {
    const screen = laptop((g) => {
      panel(g, 0, 0, 1100, 700, 0, C.navy); panel(g, 40, 40, 690, 540, 24, '#ffffff');
      g.strokeStyle = C.blue; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(120, 460); g.bezierCurveTo(260, 420, 300, 160, 470, 180); g.stroke();
      g.strokeStyle = C.coral; g.beginPath(); g.arc(560, 330, 74, 0, 7); g.stroke(); words(g, 'x² + 3', 130, 130, 60, C.navy);
      for (const [y, back, shirt, skin] of [[40, '#bddcff', C.coral, '#d99a6c'], [322, '#ffe3c8', C.teal, '#8d5a3b']] as const) {
        g.save(); g.beginPath(); g.roundRect(760, y, 300, 258, 24); g.clip(); g.fillStyle = back; g.fillRect(760, y, 300, 258);
        g.fillStyle = shirt; g.beginPath(); g.arc(910, y + 300, 118, 0, 7); g.fill(); g.fillStyle = '#2b1d1a'; g.beginPath(); g.arc(910, y + 110, 64, 0, 7); g.fill(); g.fillStyle = skin; g.beginPath(); g.arc(910, y + 124, 54, 0, 7); g.fill(); g.restore();
      }
      ['#33426e', '#33426e', C.blue, '#e0382c'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(400 + i * 100, 640, 34, 0, 7); g.fill(); });
    }); screen.scale.setScalar(1.55);
    const pen = bake(group([cyl(0.1, 0.1, 1.3, C.gold, {}, 6), cone(0.1, 0.28, C.sand, { at: [0, -0.79, 0], turn: [Math.PI, 0, 0] }), cyl(0.1, 0.1, 0.16, C.coral, { at: [0, 0.72, 0] })]));
    const bub = bubble('Got it', C.blue, C.white, 1.8);
    return { parts: [base(3, '#8fbcff'), at(screen, 0, 0.08, 0), pen, bub], from: [2.6, 3.6, 10], to: [0, 1.35, 0], tick(t) { pen.position.set(-1.1 + Math.sin(t) * 0.25, 1.75 + Math.cos(t * 1.3) * 0.18, 0.55); pen.rotation.set(0.4, 0, -0.6); bub.position.set(1.9, 3.15 + Math.sin(t * 1.2) * 0.08, -0.1); bub.rotation.y = -0.2; } };
  },
  passport(): Parts {
    const cover = group([box(2, 2.8, 0.18, mat(C.deep, 0.45), {}, 0.08), box(1.9, 2.7, 0.2, C.paper, { at: [0.06, 0, -0.03] }, 0.03), box(2, 2.8, 0.05, mat(C.deep, 0.45), { at: [0, 0, 0.12] }, 0.025),
      picture(1.7, 2.4, [680, 960], (g) => { g.clearRect(0, 0, 680, 960); words(g, 'Skill passport', 340, 150, 78, '#ffd36b', 'center'); g.strokeStyle = '#ffd36b'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(150, 610); g.lineTo(530, 610); g.moveTo(150, 610); g.bezierCurveTo(150, 340, 530, 340, 530, 610); g.moveTo(245, 600); g.lineTo(245, 450); g.moveTo(340, 600); g.lineTo(340, 420); g.moveTo(435, 600); g.lineTo(435, 450); g.stroke(); words(g, 'SkillBridge', 340, 820, 60, '#ffd36b', 'center'); }, { at: [0, 0, 0.15] }, true)]);
    const medal = bake(group([cyl(0.62, 0.62, 0.14, mat(C.gold, 0.28, 0.4), { turn: [Math.PI / 2, 0, 0] }), ring(0.5, 0.05, '#ffd36b', { at: [0, 0, 0.08] }), box(0.26, 0.8, 0.05, C.coral, { at: [-0.24, -0.75, -0.05], turn: [0, 0, -0.25] }), box(0.26, 0.8, 0.05, C.coral, { at: [0.24, -0.75, -0.05], turn: [0, 0, 0.25] }),
      tube([[-0.24, 0, 0.1], [-0.07, -0.18, 0.1], [0.26, 0.2, 0.1]], 0.055, C.white)]));
    return { parts: [base(2.7, '#ffe3c8'), cover, medal], to: [0, 1.7, 0], tick(t) { bob(cover, t, 1.85, 0.08); cover.position.x = -0.35; cover.rotation.set(-0.06, 0.35 + Math.sin(t * 0.6) * 0.2, 0.06); bob(medal, t + 1, 1.25, 0.1); medal.position.x = 1.35; medal.position.z = 0.9; medal.rotation.y = Math.sin(t * 0.9) * 0.4; } };
  },
  demand(): Parts {
    const heights = [0.8, 1.3, 1.9, 2.7], bars = heights.map((h, i) => box(0.8, h, 0.8, i === 3 ? C.gold : C.blue, { at: [-1.65 + i * 1.05, h / 2, 0] }, 0.08));
    const who = person(LOOKS[3]); who.scale.setScalar(0.85); at(who, 1.5, 2.7, 0, -0.2);
    const line = tube([[-2, 1.5, 0.75], [-0.9, 1.9, 0.75], [-0.1, 2.6, 0.75], [0.75, 3.5, 0.75]], 0.07, C.coral), tip = cone(0.2, 0.42, C.coral, { at: [0.9, 3.7, 0.75], turn: [0, 0, -0.7] });
    return { parts: [base(2.9), ...bars, who, line, tip], to: [0, 1.9, 0], tick(t) { wave(who, t); bars.forEach((b, i) => { b.scale.y = 1; b.position.z = Math.sin(t + i * 0.7) * 0.03; }); } };
  },
  ai(): Parts {
    const rows = ['Warm up: read a loop', 'Write one together', 'You try, I watch', 'Recap in one line'];
    const pad = group([box(2.3, 3, 0.14, C.wood, {}, 0.1), box(2.05, 2.7, 0.05, C.white, { at: [0, -0.06, 0.09] }, 0.02), box(0.9, 0.26, 0.16, '#b3bdd3', { at: [0, 1.42, 0.1] }),
      picture(1.95, 2.4, [780, 960], (g) => { panel(g, 0, 0, 780, 960, 0, '#ffffff'); words(g, 'Python, 60 minutes', 50, 110, 58, C.navy); rows.forEach((r, i) => { panel(g, 50, 220 + i * 170, 76, 76, 18, i < 2 ? C.blue : '#dbe6fb'); if (i < 2) { g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(70, 260 + i * 170); g.lineTo(84, 276 + i * 170); g.lineTo(108, 242 + i * 170); g.stroke(); } words(g, r, 156, 260 + i * 170, 46, C.navy, 'left', 500); }); }, { at: [0, -0.1, 0.12] })]);
    const pen = bake(group([cyl(0.1, 0.1, 1.5, C.gold, {}, 6), cone(0.1, 0.28, C.sand, { at: [0, -0.89, 0], turn: [Math.PI, 0, 0] }), cyl(0.1, 0.1, 0.16, C.coral, { at: [0, 0.82, 0] })]));
    return { parts: [base(2.6, '#ffe3c8'), pad, pen, books([-1.5, 0, 1.2])], to: [0, 1.7, 0], tick(t) { bob(pad, t, 1.85, 0.06); pad.rotation.set(-0.08, -0.18 + Math.sin(t * 0.5) * 0.12, 0); pen.position.set(1.15 + Math.sin(t * 2) * 0.07, 1.9 + Math.cos(t * 2) * 0.05, 0.75); pen.rotation.set(0.5, 0, -0.5); } };
  },
  credits(): Parts {
    const stacks = [[-1.3, 0.3, 3], [0, -0.1, 6], [1.3, 0.35, 9]].map(([x, z, n]) => { const g = new Group(); for (let i = 0; i < n; i++) { const c = coin(0.6); c.rotation.x = Math.PI / 2; c.position.set(x + Math.sin(i * 2.3) * 0.04, 0.07 + i * 0.145, z + Math.cos(i * 1.7) * 0.04); g.add(c); } return g; });
    const big = coin(0.95);
    return { parts: [base(2.6, '#8fbcff'), ...stacks, big], to: [0, 1.4, 0], tick(t) { bob(big, t, 2.6, 0.12); big.position.x = -0.55; big.rotation.y = 0.35 + Math.sin(t * 0.8 - 1.6) * 0.8; } };
  },
  safety(): Parts {
    const s = new Shape(); s.moveTo(0, 1.6); s.bezierCurveTo(0.5, 1.25, 0.95, 1.12, 1.35, 1.1); s.bezierCurveTo(1.42, -0.2, 1, -1.1, 0, -1.65); s.bezierCurveTo(-1, -1.1, -1.42, -0.2, -1.35, 1.1); s.bezierCurveTo(-0.95, 1.12, -0.5, 1.25, 0, 1.6);
    const shield = bake(group([slab(s, 0.28, mat(C.blue, 0.35), {}, 0.1), slab(s, 0.1, mat('#5f92f0', 0.35), { at: [0, 0, 0.2], scale: 0.8 }, 0.03), tube([[-0.5, -0.02, 0.34], [-0.14, -0.4, 0.34], [0.56, 0.45, 0.34]], 0.12, C.white)]));
    const a = at(person(LOOKS[0]), -1.75, 0, 0.7, 0.4), b = at(person(LOOKS[1]), 1.75, 0, 0.7, -0.4);
    return { parts: [base(2.9), shield, a, b], to: [0, 1.6, 0], tick(t) { bob(shield, t, 2, 0.08); shield.rotation.y = Math.sin(t * 0.6) * 0.35; wave(b, t); } };
  },
  contact(): Parts {
    const flap = new Shape(); flap.moveTo(-1.3, 0.85); flap.lineTo(1.3, 0.85); flap.lineTo(0, -0.25); flap.closePath();
    const letter = bake(group([box(2.7, 1.8, 0.2, C.white, {}, 0.08), slab(flap, 0.04, C.sky, { at: [0, 0, 0.13] }, 0.02), cyl(0.24, 0.24, 0.08, C.coral, { at: [0, -0.2, 0.2], turn: [Math.PI / 2, 0, 0] })]));
    const hi = bubble('Hello', C.blue, C.white, 1.9), q = bubble('?', C.gold, C.navy, 1.2);
    return { parts: [base(2.6), letter, hi, q], to: [0, 1.7, 0], tick(t) { bob(letter, t, 1.35, 0.07); letter.rotation.set(-0.12, 0.25, 0.05); hi.position.set(-0.75, 2.6 + Math.sin(t + 1) * 0.09, -0.3); q.position.set(1.35, 2.45 + Math.sin(t + 2) * 0.1, 0.2); q.rotation.y = -0.3; } };
  },
  bridge(): Parts {
    const L = 6.4, span = bridge(L, 2.1), a = person(LOOKS[0]), b = person(LOOKS[1]); a.scale.setScalar(0.72); b.scale.setScalar(0.72); span.position.y = 0.3;
    const ends = [-1, 1].map((s) => bake(group([cyl(1.25, 1.3, 0.35, C.grass, { at: [s * 3.9, 0.15, 0] }, 56), cyl(1.5, 1.6, 0.25, C.sand, { at: [s * 3.9, -0.06, 0] }, 56), tree(0.85, [s * 4.5, 0.3, -0.5])])));
    const sea = bake(group([cyl(6, 6, 0.12, '#4c9bf0', { at: [0, -0.28, 0] }, 90)])), c = coin(0.4);
    return { parts: [sea, span, ...ends, a, b, c], from: [4.4, 4.2, 15.5], to: [0, 1.2, 0], tick(t) {
      const f = (Math.sin(t * 0.35) + 1) / 2, x = 0.45 + f * 2.9, d = Math.cos(t * 0.35) > 0 ? 1 : -1;
      [[a, -1], [b, 1]].forEach(([p, s]) => { const who = p as typeof a, k = s as number; who.position.set(k * x, 0.3 + (x < L / 2 ? deckHeight(x, L) : 0.03), 0); who.rotation.y = k * d * Math.PI / 2; walk(who, x * 7, 0.8); });
      bob(c, t, 3.4); c.rotation.y = t * 1.5;
    } };
  },
  skills(): Parts {
    const code = laptop(codeScreen), music = guitar(), hola = bubble('Hola', C.coral, C.white);
    const camera = bake(group([box(1.2, 0.8, 0.5, C.ink, {}, 0.12), box(0.45, 0.2, 0.4, C.ink, { at: [0, 0.46, 0] }), cyl(0.3, 0.32, 0.35, '#4a5272', { at: [0, 0, 0.38], turn: [Math.PI / 2, 0, 0] }), cyl(0.22, 0.22, 0.06, C.sky, { at: [0, 0, 0.56], turn: [Math.PI / 2, 0, 0] }), cyl(0.07, 0.07, 0.08, C.coral, { at: [-0.42, 0.42, 0] })]));
    code.scale.setScalar(0.85); return { parts: [base(3, '#ffe3c8'), at(code, 0.1, 0.06, 0.85, 0.1), at(music, 1.75, 1.35, -0.3, -0.35), at(books([0, 0, 0]), -1.85, 0, 0.3, 0.3), camera, hola], to: [0, 1.5, 0], tick(t) { camera.position.set(-1.8, 1.15 + 0.0, 0.3); camera.rotation.y = 0.4; hola.position.set(-0.4, 2.35 + Math.sin(t) * 0.1, -0.5); music.rotation.z = -0.12 + Math.sin(t * 0.8) * 0.03; } };
  },
} satisfies Record<string, () => Parts>;

export type ModelName = keyof typeof MODELS;
export const MODEL_NAMES = Object.keys(MODELS) as ModelName[];

export function model(name: ModelName): Show {
  const { parts, tick, from = [3.2, 4.4, 11], to = [0, 1.35, 0] } = MODELS[name]();
  const root = new Group(); root.add(...parts);
  return { root, fov: 34, views: [{ from, to }], tick: (t) => tick?.(t) };
}
