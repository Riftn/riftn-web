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
  const night = surface(scale), clouds = surface(scale / 2);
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
  for (let i = 0; i < 1450; i++) {
    const x = across(), y = bend(x) + spread() * .094;
    const size = .003 + random() ** 3 * .084;
    (i % 3 ? indigo : lilac)(x, y, size, .065);
    dust(x, bend(x) + spread() * .024, size * .5, .15);
  }
  for (let i = 0; i < 6400; i++) {
    const x = across(), y = bend(x) + spread() * .092;
    night.fillStyle = i % 3 ? '#c1ceff' : '#f9d5ea';
    night.globalAlpha = random() ** 3 * .67;
    night.fillRect(x, y, .00095, .00095);
  }
  for (let i = 0; i < (tall ? 950 : 2700); i++) {
    const x = (random() - .5) * span, y = random() * .54, bright = random() ** 9;
    if (bright > .68) mist(x, y, .002 + bright * .004, .36);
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
  rock.addColorStop(.82, '#c2d0e7');
  rock.addColorStop(1, '#f4f9ff');
  night.fillStyle = rock;
  night.fill();
  for (let i = 0; i < 620; i++) {
    const u = random() * 2 - 1, v = random() * 2 - 1;
    const sea = Math.sin(u * 7) + Math.cos(v * 9) + Math.sin((u + v) * 5);
    const radius = r * (.015 + random() ** 3 * .19);
    (sea > .1 ? mist : dust)(x + u * r, y + v * r, radius, sea > .1 ? .35 : .23);
  }
  night.restore();

  const lining = brush('#c2dcff', clouds), shade = brush('#0a142a', clouds);
  for (let i = 0; i < 650; i++) {
    const u = spread() * (tall ? .21 : .41), width = .008 + random() ** 2 * .064;
    const crest = y + r * 1.65 + .019 * Math.sin(24 * u) + .008 * Math.cos(71 * u) + spread() * .018;
    lining(x + u, crest, width, .13, width * .23);
    shade(x + u, crest + .006, width * 1.2, .28, width * .35);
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
