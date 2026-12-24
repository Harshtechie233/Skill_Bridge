import { BackSide, CircleGeometry, Color, Group, LatheGeometry, Mesh, MeshStandardMaterial, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { C, bake, ball, board, box, bridge, bubble, codeScreen, coin, cyl, deckHeight, group, guitar, laptop, mat, mathsBoard, mesh, person, tree, walk, wave, books, type Look } from './kit';
import type { Show } from './stage';

const R = 10, ISLAND = 3.9, SPAN = R * 2 - ISLAND * 2 + 1.1;
export const HORIZON = '#ffe3c8';

const PEOPLE: Look[] = [
  { shirt: C.coral, pack: C.blue, long: true }, { shirt: C.gold, skin: '#8d5a3b', hair: '#17110f', pack: C.teal },
  { shirt: C.violet, skin: '#f0bd95', hair: '#6b3a1f', long: true }, { shirt: C.teal, skin: '#c98658', pack: C.coral },
];

function island() {
  const profile = [[0, 0.55], [ISLAND - 0.5, 0.55], [ISLAND - 0.18, 0.48], [ISLAND, 0.3], [ISLAND, 0.05]].map(([x, y]) => new Vector2(x, y)).reverse();
  const beach = [[0, 0.12], [ISLAND + 0.35, 0.12], [ISLAND + 0.75, -0.02], [ISLAND + 1, -0.4]].map(([x, y]) => new Vector2(x, y)).reverse();
  return [mesh(new LatheGeometry(profile, 72), C.grass), mesh(new LatheGeometry(beach, 72), C.sand)];
}

/** Four islands joined by four bridges. Seen from the front it is one swap; seen from above it is a skill circle. */
export function world(): Show {
  const root = new Group();
  const sky = new Mesh(new SphereGeometry(140, 32, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { top: { value: new Color('#5b9dfa') }, mid: { value: new Color('#bddcff') }, low: { value: new Color(HORIZON) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top, mid, low; varying float h; void main(){ vec3 c = mix(low, mid, smoothstep(0.0, 0.16, h)); gl_FragColor = vec4(mix(c, top, smoothstep(0.16, 0.75, h)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  root.add(sky);

  const water = new Mesh(new CircleGeometry(130, 48), new MeshStandardMaterial({ color: '#2f86e8', roughness: 0.32, metalness: 0.05 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.15; water.receiveShadow = true;
  root.add(water);
  const rings = [0, 1, 2, 3].map((i) => {
    const m = mesh(new CircleGeometry(ISLAND + 1.5, 64), new MeshStandardMaterial({ color: '#8cc8ff', transparent: true, opacity: 0.5, roughness: 0.4 }), { turn: [-Math.PI / 2, 0, 0] });
    m.castShadow = false; m.position.y = -0.12 + i * 0.001;
    return m;
  });

  // Front left, front right, back right, back left: the order in which each one teaches the next.
  const spots: [number, number][] = [[-R, R], [R, R], [R, -R], [-R, -R]];
  const still = new Group();
  spots.forEach(([x, z], i) => {
    still.add(group(island(), { at: [x, 0, z] }));
    rings[i].position.x = x; rings[i].position.z = z; root.add(rings[i]);
  });
  const top = 0.55;
  const plant = (x: number, z: number, s: number) => still.add(tree(s, [x, top - 0.05, z]));
  plant(-12.6, 8.1, 1.25); plant(-11.3, 7.2, 0.9); plant(-13, 10.4, 0.8);
  plant(12.6, 8.2, 1.2); plant(13.1, 9.9, 0.85); plant(8.4, 7.3, 0.8);
  plant(12.4, -11.6, 1.2); plant(8.2, -12.4, 0.95); plant(-12.7, -11.4, 1.3); plant(-8.4, -12.7, 0.9);
  still.add(box(3, 0.16, 1.9, C.paper, { at: [-10.2, top + 0.82, 8.4], turn: [0, 0.35, 0] }));
  for (const [dx, dz] of [[-1.2, -0.7], [1.2, -0.7], [-1.2, 0.7], [1.2, 0.7]]) still.add(box(0.14, 0.8, 0.14, C.wood, { at: [-10.2 + dx * 0.94 + dz * 0.34, top + 0.4, 8.4 + dz * 0.94 - dx * 0.34] }));
  still.add(cyl(0.75, 0.9, 0.3, C.paper, { at: [10.4, top + 0.1, 8.1] }), books([11.2, top, -8.4]));
  root.add(bake(still));

  const computer = laptop(codeScreen); computer.position.set(-10.2, top + 0.96, 8.4); computer.rotation.y = 0.35; computer.scale.setScalar(1.05); root.add(computer);
  const strings = guitar(); strings.position.set(10.4, top + 1.65, 8.1); strings.rotation.set(-0.08, -0.3, -0.1); strings.scale.setScalar(1.25); root.add(strings);
  const maths = board(2.8, 1.6, mathsBoard); maths.position.set(9.6, top, -10.6); maths.rotation.y = -0.4; root.add(maths);
  const hello = bubble('Hola', C.coral, C.white); hello.position.set(-10.8, top + 2.4, -10); hello.rotation.y = 0.3;
  const bonjour = bubble('Bonjour', C.white, C.navy, 2.2); bonjour.position.set(-9.1, top + 1.2, -9.4); bonjour.rotation.y = 0.3; root.add(hello, bonjour);

  const span = bridge(SPAN, 3.3);
  [[0, R, 0], [R, 0, Math.PI / 2], [0, -R, 0], [-R, 0, Math.PI / 2]].forEach(([x, z, turn], i) => {
    const b = i ? span.clone() : span;
    b.position.set(x, 0.5, z); b.rotation.y = turn; root.add(b);
  });

  const people = PEOPLE.map((look) => { const p = person(look); p.scale.setScalar(1.12); root.add(p); return p; });
  people[2].position.set(10.9, top, -8); people[3].position.set(-7.9, top, -8.6);
  people[2].rotation.y = 0.4; people[3].rotation.y = 0.2;

  const clouds = [[-58, 11, -38, 2.4], [16, 15, -44, 2.8], [40, 12, -26, 2], [34, 21, -52, 2.4]].map(([x, y, z, s]) => {
    const c = bake(group([ball(1.2, mat(C.white, 1)), ball(0.9, mat(C.white, 1), { at: [1.3, -0.15, 0.1] }), ball(0.8, mat(C.white, 1), { at: [-1.25, -0.2, 0] }), ball(0.6, mat(C.white, 1), { at: [2.2, -0.35, 0] })]));
    c.position.set(x, y, z); c.scale.setScalar(s); c.children.forEach((m) => { m.castShadow = false; }); root.add(c);
    return c;
  });
  const coins = Array.from({ length: 8 }, () => { const c = coin(0.42); root.add(c); return c; });

  const lap = (f: number, out: Vector3) => {
    const side = Math.floor(f % 4), t = f % 1, [ax, az] = spots[side], [bx, bz] = spots[(side + 1) % 4];
    const along = (t - 0.5) * 2 * R;
    out.set(ax + (bx - ax) * t, 1.9 + (Math.abs(along) < SPAN / 2 ? deckHeight(along, SPAN) : 0), az + (bz - az) * t);
  };
  const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  return {
    root, fov: 32,
    // One view for each chapter of the page.
    views: [
      { from: [7, 6.6, 35], to: [0.3, 2.2, 6] }, { from: [-4.6, 3.6, 18.6], to: [-9.2, 1.75, 8.6] }, { from: [5.2, 3.9, 19.4], to: [9.6, 2.15, 8.6] },
      { from: [4.4, 3.2, 20], to: [0, 1.9, 10] }, { from: [15, 39, 32], to: [0, 0, 0.5] },
    ],
    tick(t, p) {
      const meet = smooth(2.15, 3, p), start = 7.3, x = start - meet * (start - 0.62);
      [people[0], people[1]].forEach((who, i) => {
        const s = i ? 1 : -1, moving = meet > 0 && meet < 1 ? 1 : 0;
        who.position.set(s * x, x < SPAN / 2 ? 0.5 + deckHeight(x, SPAN) : top, 10 + (1 - meet) * 0.2);
        who.rotation.y = -s * (Math.PI / 2) * smooth(1.9, 2.3, p) + -s * 0.35 * (1 - smooth(1.9, 2.3, p));
        walk(who, meet * 46, moving);
        who.userData.arms.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * 0.16; });
      });
      if (meet < 0.02) wave(people[p < 1.5 ? 0 : 1], t);
      if (meet > 0.98) people.slice(0, 2).forEach((who) => wave(who, t));
      wave(people[2], t * 0.8); wave(people[3], t * 0.7 + 1);
      const round = smooth(3.1, 3.9, p);
      coins.forEach((c, i) => {
        if (i > 2) { c.scale.setScalar(round + 0.0001); lap(i * 0.5 + t * 0.16, c.position); }
        else {
          const f = ((t * 0.09 + i / 3) % 1), cx = -SPAN / 2 + f * SPAN;
          c.position.set(cx, 4.3 + Math.sin(f * Math.PI) * 1.1, 10); c.scale.setScalar(Math.min(1, Math.sin(f * Math.PI) * 3) * (1 - round) + 0.0001);
          if (round > 0.5) { lap(i * 0.5 + t * 0.16, c.position); c.scale.setScalar(round); }
        }
        c.scale.multiplyScalar(1 + round * 0.7);
        c.rotation.y = t * 1.6 + i;
      });
      hello.position.y = top + 2.4 + Math.sin(t) * 0.12; bonjour.position.y = top + 1.2 + Math.sin(t + 1.4) * 0.12;
      clouds.forEach((c, i) => { c.position.x += Math.sin(t * 0.05 + i) * 0.002; });
      rings.forEach((r, i) => { r.scale.setScalar(1 + Math.sin(t * 0.9 + i) * 0.035); });
    },
  };
}
