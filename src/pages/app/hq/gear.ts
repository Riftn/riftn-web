import * as T from 'three';
import { LEGAL } from './floor';
import { at, block, matte as coat, put } from './kit';
import { mark } from './mark';
import phones from './phones.webp';
import { screenSize } from './screens';

/** One desk's own laptop and phones: body, keys, and the colours of the two phones and their cables. */
export type Kit = { body: number; keys: number; phone: number; other: number; cable: number; wire: number };
export const kits: Kit[] = [
  { body: 0xc9ced8, keys: 0x15181f, phone: 0xd9b48f, other: 0x2b2f38, cable: 0xf2f3f6, wire: 0x23262e },
  { body: 0x3a3f4b, keys: 0x0d0f14, phone: 0x31507d, other: 0xd7dbe2, cable: 0xff8a3c, wire: 0xf2f3f6 },
  { body: 0x24324f, keys: 0x0c111c, phone: 0xc85a24, other: 0x6f6a9c, cable: 0x5ad1ff, wire: 0x23262e },
  { body: 0xc79a86, keys: 0x241a1a, phone: 0xe9e6df, other: 0x2f5a4c, cable: 0xf2f3f6, wire: 0xffd24a },
  { body: 0x17191f, keys: 0x07080b, phone: 0x55585f, other: 0x9fc3dd, cable: 0xb38bff, wire: 0xf2f3f6 },
  { body: 0xb9bec8, keys: 0x101217, phone: 0x1b1d22, other: 0xe6e8ec, cable: 0xf2f3f6, wire: 0x23262e },
];

/** What the phones have open: Riftn itself, eight of its own screens in several of its themes, side by side on one sheet. */
const OPEN = { across: 4, down: 2 };

/** Parts with the same finish share it, so they are drawn together. */
const finishes = new Map<string, T.Material>();
const matte = (color: number, rough: number, metal = 0) => {
  const key = [color, rough, metal].join();
  if (!finishes.has(key)) finishes.set(key, coat(color, rough, metal));
  return finishes.get(key)!;
};

/** What the desks have in common, made once for a room. */
export type Shared = { open: T.Material; light: T.Material };
export function sharedGear(): Shared {
  const map = new T.TextureLoader().load(phones);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return {
    open: new T.MeshBasicMaterial({ map }),
    light: new T.MeshBasicMaterial({ color: new T.Color(0xf6f8ff).multiplyScalar(1.12) }),
  };
}

/**
 * A Riftn laptop, open towards whoever types, with the mark lit on the lid. On either side a phone stands on a stand,
 * plugged into the laptop: one with three round lenses in a square, one with a row of single lenses.
 */
export function gear(root: T.Group, seat: number, z: number, which: number, page: T.Texture, shared: Shared) {
  const { open, light: badgeLight } = shared;
  const kit = kits[which], shell = matte(kit.body, 0.34, 0.82), keys = matte(kit.keys, 0.6, 0.1), black = matte(0x050608, 0.22, 0.3), metal = matte(0xb9bfca, 0.24, 0.9), lens = matte(0x0a0f1c, 0.06, 0.6);
  const top = 0.9035, hinge = z - 0.035;
  put(root, block(0.62, 0.017, 0.41, 0.008), shell, seat, top + 0.0085, hinge - 0.205);
  put(root, block(0.55, 0.003, 0.17, 0.0015), keys, seat, top + 0.0175, hinge - 0.125);
  put(root, block(0.2, 0.002, 0.12, 0.001), matte(kit.body, 0.2, 0.7), seat, top + 0.0175, hinge - 0.305);
  const cap = new T.BoxGeometry(0.0325, 0.007, 0.0265), dark = matte(kit.keys, 0.42, 0.15);
  for (let row = 0; row < 4; row++) for (let j = 0; j < 14; j++) if (row < 3 || j < 4 || j > 9) put(root, cap, dark, seat + (j - 6.5) * 0.0385, top + 0.021, hinge - 0.063 - row * 0.0365);
  put(root, block(0.205, 0.007, 0.0265, 0.0028), dark, seat, top + 0.021, hinge - 0.1725);
  put(root, new T.CylinderGeometry(0.0075, 0.0075, 0.54, 14), black, seat, top + 0.018, hinge, 0, 0, Math.PI / 2);

  // Opened wide on the desk of the one who sits, so he can be seen behind it.
  const lid = new T.Group(); lid.position.set(seat, top + 0.018, hinge); lid.rotation.x = which === LEGAL ? 0.98 : 0.26; root.add(lid);
  put(lid, block(0.62, 0.352, 0.011, 0.005), shell, 0, 0.178, 0.002);
  put(lid, block(0.606, 0.338, 0.002, 0.001), black, 0, 0.178, -0.0042);
  const view = new T.Mesh(new T.PlaneGeometry(0.586, 0.586 * screenSize), new T.MeshBasicMaterial({ map: page })); view.position.set(0, 0.181, -0.0056); view.rotation.y = Math.PI; lid.add(view);
  put(lid, new T.CylinderGeometry(0.0022, 0.0022, 0.001, 10), lens, 0, 0.341, -0.0056, Math.PI / 2);
  const badge = new T.ShapeGeometry(mark(), 10); badge.scale(1.15, 1.15, 1);
  const logo = new T.Mesh(badge, badgeLight); logo.position.set(0, 0.176, 0.0082); lid.add(logo);

  for (const side of [-1, 1]) {
    // From the seat, so the first phone sits on the same hand at every desk.
    const samsung = side > 0, tint = samsung ? kit.other : kit.phone, x = seat + side * 0.39, at0 = z + 0.03, body = matte(tint, 0.26, 0.55), w = samsung ? 0.094 : 0.09, h = 0.19;
    const phone = new T.Group(); phone.position.set(x, 1.055, at0); phone.rotation.set(0.24, side * -0.32, 0, 'YXZ'); root.add(phone);
    const corner = samsung ? 0.006 : 0.016, outline = new T.Shape(), hw = w / 2 - corner, hh = h / 2 - corner;
    outline.absarc(hw, hh, corner, 0, Math.PI / 2, false); outline.absarc(-hw, hh, corner, Math.PI / 2, Math.PI, false); outline.absarc(-hw, -hh, corner, Math.PI, Math.PI * 1.5, false); outline.absarc(hw, -hh, corner, Math.PI * 1.5, Math.PI * 2, false);
    const slab = new T.ExtrudeGeometry(outline, { depth: 0.007, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 8 }); slab.translate(0, 0, -0.0035);
    put(phone, slab, body);
    const face = new T.ShapeGeometry(outline, 8), uv = face.attributes.uv, spot = face.attributes.position;
    // No two phones on one desk show the same screen.
    const shown = (which * 2 + (samsung ? 1 : 0)) % (OPEN.across * OPEN.down), left = shown % OPEN.across, up = OPEN.down - 1 - Math.floor(shown / OPEN.across);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (left + spot.getX(i) / w + 0.5) / OPEN.across, (up + spot.getY(i) / h + 0.5) / OPEN.down);
    const glass = new T.Mesh(face, open); glass.rotation.y = Math.PI; glass.position.z = -0.0052; glass.scale.set(0.95, 0.97, 1); phone.add(glass);
    const back = new T.Mesh(new T.ShapeGeometry(outline, 8), black); back.rotation.y = Math.PI; back.position.z = -0.005; phone.add(back);
    if (samsung) {
      put(phone, new T.CylinderGeometry(0.0022, 0.0022, 0.001, 12), black, 0, h / 2 - 0.0085, -0.0058, Math.PI / 2);
      for (let i = 0; i < 3; i++) { put(phone, new T.CylinderGeometry(0.0108, 0.0108, 0.004, 24), metal, -w / 2 + 0.02, h / 2 - 0.022 - i * 0.026, 0.0062, Math.PI / 2); put(phone, new T.CylinderGeometry(0.0088, 0.0088, 0.0048, 24), lens, -w / 2 + 0.02, h / 2 - 0.022 - i * 0.026, 0.0064, Math.PI / 2); }
    } else {
      put(phone, block(0.024, 0.0068, 0.001, 0.0005), black, 0, h / 2 - 0.0085, -0.0058);
      put(phone, block(0.05, 0.05, 0.004, 0.0019), body, -w / 2 + 0.031, h / 2 - 0.031, 0.0062);
      for (const [u, v] of [[-0.011, 0.011], [-0.011, -0.011], [0.0115, 0]]) { put(phone, new T.CylinderGeometry(0.0098, 0.0098, 0.004, 24), metal, -w / 2 + 0.031 + u, h / 2 - 0.031 + v, 0.0088, Math.PI / 2); put(phone, new T.CylinderGeometry(0.0082, 0.0082, 0.005, 24), lens, -w / 2 + 0.031 + u, h / 2 - 0.031 + v, 0.0089, Math.PI / 2); }
    }
    // The stand: a round foot, a post behind the phone and a lip that holds it.
    put(root, new T.CylinderGeometry(0.044, 0.048, 0.01, 32), metal, x, top + 0.005, at0 + 0.02);
    put(root, new T.CylinderGeometry(0.0058, 0.0058, 0.12, 14), metal, x, top + 0.062, at0 + 0.022);
    put(phone, block(0.05, 0.06, 0.004, 0.0019), metal, 0, -0.035, 0.0085); put(phone, block(0.056, 0.007, 0.02, 0.003), metal, 0, -h / 2 - 0.004, 0);
    // Out of the bottom of the phone, down to the desk, and round into the side of the laptop.
    const low = at(x - side * 0.004, 0.952, at0 - 0.02), plug = at(seat + side * 0.312, top + 0.0095, hinge - 0.09), droop = at(x - side * 0.01, top + 0.006, at0 - 0.09);
    const cable = new T.CatmullRomCurve3([low, at(x + side * 0.004, 0.921, at0 - 0.045), droop, at(x + side * 0.012, top + 0.004, at0 - 0.17), at(x - side * 0.02, top + 0.005, hinge - 0.135), plug]);
    put(root, new T.TubeGeometry(cable, 40, 0.0032, 8), matte(samsung ? kit.wire : kit.cable, 0.55), 0, 0, 0);
    put(root, block(0.022, 0.0075, 0.013, 0.003), metal, seat + side * 0.32, top + 0.0095, hinge - 0.09);
  }
}
