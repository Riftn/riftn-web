/** The same celestial view is painted before Three loads and projected onto the dome afterwards. */
export const horizon = 0.64;
export const entranceLift = (tall: boolean) => tall ? .17 : .095;
export const skyWidth = (tall: boolean) => tall ? .85 : 2.4;
export const moonPosition = (tall: boolean) => tall
  ? { x: -.094, y: .158, r: .022 }
  : { x: -.222, y: .147, r: .036 };

function paint(tall: boolean) {
  // Coordinates are measured in screen heights from the top centre, independent of the crop.
  const span = skyWidth(tall), scale = tall ? 1200 : 1000;
  let seed = 193;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spread = () => random() + random() + random() - 1.5;
  const surface = (density: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = span * density;
    canvas.height = horizon * density;
    const pen = canvas.getContext('2d');
    if (!pen) return null;
    pen.setTransform(density, 0, 0, density, canvas.width / 2, 0);
    return pen;
  };
  const night = surface(scale), clouds = surface(tall ? 1000 : 800);
  if (!night || !clouds) return { night: document.createElement('canvas'), clouds: document.createElement('canvas') };
  const air = night.createLinearGradient(0, 0, 0, horizon);
  air.addColorStop(0, '#020513');
  air.addColorStop(.42, '#070f26');
  air.addColorStop(.82, '#162c4c');
  air.addColorStop(1, '#080d19');
  night.fillStyle = air;
  night.fillRect(-span / 2, 0, span, horizon);

  // Reuse a handful of soft brushes for the dust lanes, lunar seas and cloud banks.
  const brush = (colour: string, pen = night) => {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 96;
    const ink = stamp.getContext('2d')!;
    const falloff = ink.createRadialGradient(48, 48, 0, 48, 48, 48);
    falloff.addColorStop(0, colour);
    falloff.addColorStop(.46, colour + '70');
    falloff.addColorStop(1, colour + '00');
    ink.fillStyle = falloff;
    ink.fillRect(0, 0, 96, 96);
    return (x: number, y: number, r: number, opacity: number, height = r) => {
      pen.globalAlpha = opacity;
      pen.drawImage(stamp, x - r, y - height, 2 * r, 2 * height);
    };
  };
  const indigo = brush('#5662b9'), lilac = brush('#caa0ce'), mist = brush('#bcdbff'), dust = brush('#050718');
  const bend = (x: number) => .32 - x * (tall ? 1.36 : .53) + .014 * Math.sin(22 * x) + .004 * Math.cos(61 * x);
  const across = () => random() * (tall ? .52 : 1.05) - .16;
  // A broken silver core on both sides of the dark rift.
  const ridge = (x: number) => bend(x) + .009 * Math.sin(83 * x) + .004 * Math.cos(201 * x);
  const knots = (x: number) => .58 + .24 * Math.sin(x * 53) + .18 * Math.sin(x * 132);
  for (let i = 0; i < 1450; i++) {
    const x = across(), y = bend(x) + spread() * .094;
    const size = .002 + random() ** 3 * .064;
    (i % 3 ? indigo : lilac)(x, y, size, .08);
    const spine = ridge(x), side = i % 4 ? -1 : 1;
    (side < 0 ? lilac : indigo)(x, spine + side * (.025 + .018 * spread()), size * .52, .22 * knots(x));
    dust(x, spine + spread() * .016, size * .45, .24);
  }
  for (let i = 0; i < 6400; i++) {
    const x = across(), edge = ridge(x), y = i % 3 ? edge + spread() * .105 : edge - .024 + spread() * .028;
    night.fillStyle = i % 3 ? '#c1ceff' : '#ffe0ed';
    night.globalAlpha = random() ** 2 * (.38 + knots(x) * .52) * Math.min(1, Math.abs(y - edge) * 80);
    const dot = i % 17 ? .001 : .00165;
    night.fillRect(x, y, dot, dot);
  }
  for (let i = 0; i < (tall ? 950 : 2700); i++) {
    const x = (random() - .5) * span, y = random() * .54, bright = random() ** 9;
    if (bright > .8) mist(x, y, .002 + bright * .003, .26);
    night.globalAlpha = .24 + random() * .74;
    night.fillStyle = i % 5 ? '#d2e3ff' : '#ffe3ce';
    const radius = .00035 + .00105 * bright;
    night.beginPath();
    night.arc(x, y, radius, 0, Math.PI * 2);
    night.fill();
  }

  const { x, y, r } = moonPosition(tall);
  mist(x, y, 5 * r, .34);
  mist(x, y, 1.8 * r, .46);
  night.save();
  night.globalAlpha = 1;
  night.beginPath();
  night.arc(x, y, r, 0, Math.PI * 2);
  night.clip();
  const rock = night.createRadialGradient(x + .35 * r, y + .24 * r, 0, x, y, r);
  rock.addColorStop(0, '#ffffff');
  rock.addColorStop(.82, '#d7e3f7');
  rock.addColorStop(1, '#f4f9ff');
  night.fillStyle = rock;
  night.fill();
  for (let i = 0; i < 620; i++) {
    const u = random() * 2 - 1, v = random() * 2 - 1;
    const sea = Math.sin(u * 7) + Math.cos(v * 9) + Math.sin((u + v) * 5);
    const radius = r * (.015 + random() ** 3 * .19);
    (sea > .1 ? mist : dust)(x + u * r, y + v * r, radius, sea > .1 ? .3 : .18);
  }
  night.restore();

  // Keep the entire rolling edge beneath the disc, including at the extremes of its drift.
  const lining = brush('#d9e8ff', clouds), shade = brush('#091023', clouds);
  for (let i = 0; i < 690; i++) {
    const u = spread() * (tall ? .15 : .32), width = .002 + random() ** 2 * .019;
    const fold = .009 * Math.cos(u * 32) + .004 * Math.sin(107 * u) + .002 * Math.cos(311 * u);
    const crest = y + r + .031 + fold + spread() * .005;
    const silver = .14 + .32 * Math.exp(-Math.abs(u) * 18);
    lining(x + u, crest, width, silver, width * .52);
    shade(x + u, crest + .004, width * 1.35, .72, width * .75);
    shade(x + u, crest + .011, width * 2.4, .44, width * .92);
  }
  return { night: night.canvas, clouds: clouds.canvas };
}

type NightWindow = Window & { __streetLights?: number; __streetMoon?: { tall: boolean; art: ReturnType<typeof paint> } };

export const nightStart = () => (window as NightWindow).__streetLights;

/** The boot page and the application can be separate bundles. Keep one pair of textures per visit. */
export function moonlight(tall: boolean) {
  const page = window as NightWindow;
  if (page.__streetMoon?.tall !== tall) page.__streetMoon = { tall, art: paint(tall) };
  return page.__streetMoon.art;
}

export function forgetMoonlight() {
  delete (window as NightWindow).__streetMoon;
  delete (window as NightWindow).__streetLights;
}
