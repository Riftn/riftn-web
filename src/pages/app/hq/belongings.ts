import * as T from 'three';
import { album, type Picture } from './album';
import { desks } from './floor';
import { block, matte, put } from './kit';

const TOP = 0.904;
const gold = matte(0xd6a842, 0.24, 0.9), silver = matte(0xc4cad3, 0.2, 0.95), black = matte(0x0d0f15, 0.35, 0.3), white = matte(0xc6cbd5, 0.5), wood = matte(0x6b452b, 0.6), red = matte(0xd42f3c, 0.3), rust = matte(0xa8663c, 0.5, 0.7), green = matte(0x3f8f58, 0.7), cork = matte(0xf2e6c8, 0.8);
const tube = (r: number, h: number, r2 = r, around = 20) => new T.CylinderGeometry(r, r2, h, around);
const ball = (r: number, around = 16) => new T.SphereGeometry(r, around, Math.max(8, around * 0.6));

/** What each of them brought from home. It stands along the front of the desk, turned to whoever comes by, and is baked with the rest of the room. */
export function belongings(room: T.Object3D) {
  const { material, cut } = album();
  desks.forEach(({ x, z, name }) => {
    const s = Math.sign(x);
    /** `u` runs from the shelf side of the desk to the side with the big screen, the same way at every desk. */
    const spot = (u: number, v: number, turn = 0) => { const group = new T.Group(); group.position.set(x + s * u, TOP, z + v); group.rotation.y = turn; room.add(group); return group; };
    const frame = (picture: Picture, u: number, v: number, w: number, finish: T.Material, turn = 0, round = false) => {
      const h = w * 0.8, stand = spot(u, v, turn), lean = new T.Group(); lean.rotation.x = -0.24; stand.add(lean);
      if (round) {
        put(lean, tube(h / 2 + 0.014, 0.014, undefined, 40), finish, 0, h / 2 + 0.014, 0, Math.PI / 2);
        const disc = new T.CircleGeometry(h / 2, 40), uv = disc.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * 0.8);
        put(lean, cut(disc, picture), material, 0, h / 2 + 0.014, 0.0078);
      } else {
        put(lean, block(w + 0.03, h + 0.03, 0.014, 0.005), finish, 0, h / 2 + 0.015, 0);
        put(lean, cut(new T.PlaneGeometry(w, h), picture), material, 0, h / 2 + 0.015, 0.0078);
      }
      put(stand, block(0.03, h * 0.75, 0.006, 0.002), finish, 0, h * 0.36, -h * 0.26, 0.3);
    };
    const flat = (picture: Picture, u: number, v: number, w: number, turn: number, thick: number, cover: T.Material) => {
      const pad = spot(u, v, turn);
      put(pad, block(w, thick, w * 0.8, 0.004), cover, 0, thick / 2, 0);
      put(pad, cut(new T.PlaneGeometry(w * 0.96, w * 0.76), picture), material, 0, thick + 0.0008, 0, -Math.PI / 2);
    };
    const bolts = (group: T.Object3D, many: number, width: number, y: number) => { for (let i = 0; i < many; i++) put(group, tube(0.011, 0.012, undefined, 6), i % 3 ? silver : rust, Math.cos(i * 2.4) * width * Math.sqrt(i / many), y + (i % 3) * 0.006, Math.sin(i * 2.4) * width * Math.sqrt(i / many), i, i * 2, 0); };

    if (name === 'Echo') {
      frame('echos', -0.08, 0.36, 0.25, gold, s * -0.08); frame('gary', 0.3, 0.38, 0.15, white, s * 0.14);
      flat('ideas', -0.72, 0.38, 0.17, 0.25, 0.026, cork);
      // The big button. Nobody has told him it does nothing.
      const button = spot(-0.42, 0.37); put(button, block(0.15, 0.035, 0.15, 0.012), matte(0xf2c230, 0.4), 0, 0.0175); put(button, tube(0.048, 0.03, 0.052, 28), red, 0, 0.05); put(button, tube(0.058, 0.008, undefined, 28), black, 0, 0.038);
      const jar = spot(0.66, 0.38); put(jar, tube(0.05, 0.05, 0.046), matte(0x9fb8c8, 0.1, 0.4), 0, 0.025); put(jar, tube(0.053, 0.008), silver, 0, 0.052); bolts(jar, 14, 0.042, 0.06);
      const duck = spot(0.5, 0.42, s * 0.5); const yellow = matte(0xffcf2e, 0.35); put(duck, ball(0.036), yellow, 0, 0.03).scale.set(1, 0.8, 1.25); put(duck, ball(0.024), yellow, 0, 0.068, 0.018); put(duck, tube(0.002, 0.02, 0.01, 10), matte(0xff7a1e, 0.4), 0, 0.066, 0.046, Math.PI / 2); for (const e of [-1, 1]) put(duck, ball(0.0042, 8), black, e * 0.012, 0.076, 0.036);
    } else if (name === 'Mira') {
      frame('miras', -0.02, 0.36, 0.27, silver, 0, true); frame('moon', -0.46, 0.37, 0.21, wood, s * -0.12); frame('orbit', 0.3, 0.39, 0.13, white);
      // Three stones, biggest first, exactly in line.
      const stones = spot(0.7, 0.4); [0.036, 0.027, 0.018].reduce((y, r, i) => { put(stones, ball(r), matte([0x9aa3b3, 0x6f7b90, 0xc3cad6][i], 0.5), 0, y + r * 0.6).scale.y = 0.6; return y + r * 1.2; }, 0);
      const tree = spot(0.52, 0.38); put(tree, block(0.13, 0.032, 0.08, 0.01), white, 0, 0.016); put(tree, tube(0.006, 0.09, 0.011, 8), wood, -0.01, 0.07, 0, 0, 0, 0.35); put(tree, tube(0.004, 0.06, 0.006, 8), wood, 0.008, 0.105, 0, 0, 0, -0.7); for (const [a, b, c] of [[-0.03, 0.125, 0.045], [0.034, 0.13, 0.038], [0.005, 0.155, 0.034]]) put(tree, ball(c), green, a, b).scale.y = 0.5;
      // For the lamps. And the moon. You never know.
      const hat = spot(-0.77, 0.37, 0.4), foil = matte(0x8b919c, 0.3, 1); put(hat, new T.ConeGeometry(0.075, 0.13, 7, 3), foil, 0, 0.07); put(hat, new T.TorusGeometry(0.072, 0.009, 5, 9), foil, 0, 0.012, 0, Math.PI / 2); put(hat, ball(0.012, 7), foil, 0, 0.138);
    } else if (name === 'Kai') {
      frame('kais', 0.02, 0.36, 0.25, matte(0x2e6fd0, 0.35), s * -0.06); frame('crush', 0.72, 0.18, 0.1, matte(0xff6fa3, 0.35), s * 0.5);
      flat('poem', -0.38, 0.38, 0.19, 0.18, 0.012, matte(0x23407a, 0.6)); const pen = spot(-0.24, 0.4, 0.9); put(pen, tube(0.0045, 0.14, undefined, 10), black, 0, 0.006, 0, 0, 0, Math.PI / 2);
      const tray = spot(0.36, 0.4); put(tray, tube(0.062, 0.018, 0.05, 28), matte(0x3b4454, 0.15, 0.6), 0, 0.009); put(tray, tube(0.05, 0.004, undefined, 28), matte(0x4a4d54, 1), 0, 0.0185);
      for (let i = 0; i < 4; i++) { const stub = new T.Group(); stub.rotation.y = i * 1.7; stub.position.y = 0.024; tray.add(stub); put(stub, tube(0.0042, 0.026 + i * 0.004, undefined, 8), white, 0.022, 0, 0, 0, 0, Math.PI / 2 - 0.2); put(stub, tube(0.0044, 0.012, undefined, 8), matte(0xd08a3e, 0.7), 0.042, -0.002, 0, 0, 0, Math.PI / 2 - 0.2); }
      const lighter = spot(0.49, 0.41, -0.3); put(lighter, block(0.032, 0.05, 0.014, 0.004), matte(0xff7a1e, 0.3), 0, 0.025); put(lighter, block(0.03, 0.014, 0.013, 0.003), silver, 0, 0.056);
      const knot = spot(-0.7, 0.38); [0x5ad1ff, 0xf2f3f6, 0xffd24a, 0xff6fa3, 0x23262e].forEach((c, i) => put(knot, new T.TorusGeometry(0.05 - i * 0.004, 0.0062, 7, 26), matte(c, 0.5), 0, 0.05, 0, i * 0.7, i * 1.3, 0));
    } else if (name === 'Juno') {
      frame('junos', -0.02, 0.36, 0.27, gold, s * -0.06); frame('headshot', 0.33, 0.38, 0.17, black, s * 0.12);
      const cup = spot(-0.42, 0.37); put(cup, block(0.08, 0.035, 0.08, 0.006), black, 0, 0.0175); put(cup, tube(0.008, 0.05, 0.02, 16), gold, 0, 0.06); put(cup, new T.LatheGeometry([[0, 0], [0.02, 0.004], [0.045, 0.04], [0.05, 0.09], [0.044, 0.09], [0.038, 0.045], [0, 0.012]].map(([r, h]) => new T.Vector2(r, h)), 24), gold, 0, 0.08); for (const e of [-1, 1]) put(cup, new T.TorusGeometry(0.022, 0.005, 8, 16), gold, e * 0.055, 0.135);
      const bucket = spot(0.68, 0.38); put(bucket, cut(new T.CylinderGeometry(0.066, 0.05, 0.12, 24, 1, true, -Math.PI / 2, Math.PI * 2), 'popcorn'), material, 0, 0.06); bolts(bucket, 26, 0.056, 0.115); put(bucket, tube(0.062, 0.01), rust, 0, 0.106);
      const board = spot(-0.72, 0.42, 0.15); put(board, block(0.2, 0.15, 0.01, 0.003), black, 0, 0.076, 0, -0.25); put(board, cut(new T.PlaneGeometry(0.19, 0.14), 'clapper'), material, 0, 0.0775, 0.0058, -0.25);
      // Two player.
      const pad = spot(0.12, 0.47, 0.3), shell = matte(0x20242f, 0.45); put(pad, block(0.1, 0.022, 0.055, 0.01), shell, 0, 0.018); for (const e of [-1, 1]) { put(pad, ball(0.024), shell, e * 0.046, 0.016, 0.018).scale.set(0.8, 0.7, 1.3); put(pad, tube(0.0095, 0.012, undefined, 14), silver, e * 0.022, 0.032, 0.012); } [0x5dffa0, 0xff5560, 0x6f8bff, 0xffd24a].forEach((c, i) => put(pad, tube(0.0044, 0.006, undefined, 10), matte(c, 0.3), 0.038 + Math.cos(i * 1.57) * 0.009, 0.031, -0.008 + Math.sin(i * 1.57) * 0.009));
    } else if (name === 'Legal') {
      frame('team', 0.02, 0.38, 0.22, black, s * -0.06);
      const brass = matte(0xc79a4b, 0.26, 1), paper = matte(0xe9e6dc, 0.85);
      // The scales, dead level. He checks them every morning.
      const scales = spot(-0.42, 0.36); put(scales, tube(0.055, 0.014, 0.062, 32), brass, 0, 0.007); put(scales, tube(0.006, 0.24, 0.009, 14), brass, 0, 0.13); put(scales, ball(0.013), brass, 0, 0.258); put(scales, tube(0.0045, 0.24, undefined, 10), brass, 0, 0.236, 0, 0, 0, Math.PI / 2);
      for (const e of [-1, 1]) { for (const a of [-1, 1]) put(scales, tube(0.0014, 0.105, undefined, 6), brass, e * 0.118 + a * 0.02, 0.187, 0, 0, 0, a * 0.39); put(scales, new T.LatheGeometry([[0, 0], [0.024, 0.004], [0.042, 0.018], [0.04, 0.018], [0.022, 0.007], [0, 0.003]].map(([r, h]) => new T.Vector2(r, h)), 28), brass, e * 0.118, 0.122); }
      const gavel = spot(0.32, 0.41, s * 0.5); put(gavel, tube(0.05, 0.018, 0.054, 32), wood, 0, 0.009); put(gavel, tube(0.024, 0.085, undefined, 24), wood, 0, 0.042, 0, 0, 0, Math.PI / 2); for (const e of [-1, 1]) put(gavel, tube(0.0252, 0.008, undefined, 24), brass, e * 0.03, 0.042, 0, 0, 0, Math.PI / 2); put(gavel, tube(0.0075, 0.17, 0.0095, 14), wood, 0, 0.034, 0.1, Math.PI / 2 + 0.1);
      // Read twice, both piles. The small print goes in the smaller one.
      const pile = spot(0.68, 0.38, 0.12); for (let i = 0; i < 9; i++) put(pile, block(0.15, 0.0055, 0.19, 0.001), i === 5 ? matte(0xc23b4a, 0.6) : paper, Math.sin(i * 5) * 0.004, 0.003 + i * 0.006, 0, 0, Math.sin(i * 3) * 0.06); put(pile, tube(0.004, 0.13, undefined, 10), black, 0.01, 0.06, 0, 0, 0.5, Math.PI / 2);
      const spare = spot(-0.74, 0.4, -0.3); put(spare, tube(0.075, 0.006, undefined, 36), black, 0, 0.003); put(spare, tube(0.05, 0.075, 0.046, 32), black, 0, 0.042); put(spare, tube(0.0475, 0.014, undefined, 32), matte(0x3d414c, 0.3), 0, 0.014);
    } else {
      frame('atlases', -0.06, 0.4, 0.25, wood, s * -0.06); frame('team', -0.42, 0.38, 0.2, silver, s * -0.14);
      const sign = spot(0.86, 0.42, s * 0.1); put(sign, block(0.22, 0.085, 0.03, 0.006), wood, 0, 0.043, 0, -0.2); put(sign, cut(new T.PlaneGeometry(0.205, 0.075), 'plate'), material, 0, 0.0462, 0.0158, -0.2);
      // It has its own cushion, and nobody else may touch it.
      const throne = spot(0.26, 0.44, -0.25); put(throne, block(0.2, 0.032, 0.1, 0.015), matte(0x7a1f33, 0.85), 0, 0.016); put(throne, block(0.16, 0.014, 0.036, 0.006), black, 0, 0.039); for (let i = 0; i < 6; i++) put(throne, tube(0.0052, 0.005, undefined, 10), i ? silver : red, -0.06 + i * 0.022, 0.047);
      const globe = spot(-0.74, 0.4); put(globe, tube(0.045, 0.012, 0.05, 24), gold, 0, 0.006); put(globe, tube(0.006, 0.05), gold, 0, 0.034); put(globe, new T.TorusGeometry(0.068, 0.004, 8, 32), gold, 0, 0.115, 0, 0, 0.5, 0); put(globe, ball(0.06, 24), matte(0x8b91a0, 0.85), 0, 0.115); for (const [a, b, c] of [[0.02, 0.13, 0.016], [-0.025, 0.1, 0.02], [0.01, 0.085, 0.012]]) put(globe, ball(c, 12), matte(0x5f6675, 0.9), a, b, Math.sqrt(0.0036 - a * a - (b - 0.115) ** 2) - c * 0.82);
    }
  });
}
