// Draw in face UV space. One transparent layer per distinct look, shared by
// the character in the editor, its portrait and everyone wearing it online.
export function paintAnimeFace(ctx, { eye, iris, brows, mouth, blush }) {
  ctx.save();
  ctx.scale(ctx.canvas.width / 512, ctx.canvas.height / 512);
  ctx.lineCap = 'round';
  function path(data, fill, stroke, width = 1) {
    const p = new Path2D(data);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(p);
    }
  }
  function oval(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function wash(x, y, w, h, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'transparent');
    oval(0, 0, 1, 1, g);
    ctx.restore();
  }
  function ramp(y, height, stops) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + height);
    for (const [at, colour] of stops) gradient.addColorStop(at, colour);
    return gradient;
  }

  const ink = '#271522';
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(256 + 88 * sign, 277);
    ctx.scale(sign, 1);
    const sharp = eye === 'sharp';
    const sleepy = eye === 'sleepy';
    wash(18, -16, 84, 59, '#903d5885');
    wash(5, 29, 72, 28, '#cc62643d');
    if (blush) {
      wash(35, 53, 84, 41, '#fa52695c');
      for (let i = 0; i < 4; i++) {
        const x = 19 + i*7;
        path(`M${x} 54 l5 -8`, null, '#ce586945', 1.6);
      }
    }
    ctx.save();
    ctx.translate(0, sharp ? 4 : 0);
    ctx.rotate(sharp ? -.105 : .02);
    path('M-47 -50 Q-10 -80 52 -65 Q2 -71 -38 -48 Q-45 -45 -47 -50Z', brows);
    path('M-45 -50 Q-8 -74 48 -65', null, '#49243699', 3);
    ctx.restore();
    if (eye === 'happy') {
      path('M-47 13 Q-6 -39 60 -7 L46 -2 Q-7 -24 -47 13Z', ink);
      ctx.restore();
      continue;
    }
    if (sleepy) ctx.scale(1, .54);
    else if (eye === 'round' || eye === 'sparkle') ctx.scale(1, 1.17);
    const upper = sharp ? 'M-47 11 C-27 -31 6 -34 52 -25' : 'M-47 11 C-32 -32 12 -43 52 -17';
    const eyePath = new Path2D(upper + ' Q42 37 -6 33 Q-33 32 -47 11Z');
    ctx.save();
    ctx.clip(eyePath);
    ctx.fillStyle = ramp(-36, 70, [[0,'#806581'],[.39,'#e3dae6'],[.7,'#fff8fa'],[1,'#f9e5e2']]);
    ctx.fillRect(-60,-50,120,100);
    ctx.translate(-4, 0);
    if (sleepy) ctx.scale(1, 1.5);
    oval(0, 0, 33, 39, '#23172c');
    oval(0, 0, 30, 36, ramp(-35, 70, [[0,'#12112a'],[.32,'#26203e'],[.65,iris],[1,'#e6faff']]));
    ctx.globalCompositeOperation = 'screen';
    wash(0, 21, 29, 15, iris);
    for (let i = 0; i < 19; i++) {
      ctx.save();
      ctx.rotate((i-9)*.127);
      path(`M0 17 L1 ${22 + (i*7)%9}`, null, '#e2fcff59', 1.5);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    oval(0, -3, 13, 22, '#171228');
    oval(0, -5, 8, 15, '#0d0a1e');
    oval(-12 * sign,-14, 9, 7, '#ffffff');
    oval(15 * sign, 13, 4, 4, '#ffffffde');
    oval(-18 * sign,-4, 2.2, 2.2, '#ffffffc9');
    if (eye === 'sparkle') path('M0 -16 L3 -3 L14 0 L3 3 L0 16 L-3 3 L-14 0 L-3 -3Z', '#fff');
    ctx.restore();
    path(upper + (sharp ? ' L65 -32 Q58 -19 45 -12 C24 -30 -20 -27 -47 11Z' :
      ' L65 -24 Q59 -12 46 -5 C28 -31 -19 -31 -47 11Z'), ink);
    path(upper, null, ink, 3.5);
    path(sharp ? 'M28 -27 L53 -38 L46 -25 L60 -34 L52 -19Z' :
      'M27 -25 L48 -35 L44 -22 L57 -29 L52 -14Z', ink);
    path('M-38 -15 Q-6 -48 31 -36', null, '#984959a6', 2);
    path('M21 26 Q40 17 47 1 M34 18 l8 2 M40 12 l8 1', null, '#552633c9', 2);
    path('M-19 33 Q-4 37 11 33', null, '#fff2eb9c', 2.5);
    ctx.restore();
  }
  wash(257,340,26,14,'#e17d7652');
  path('M254 329 L262 340 L254 343', '#a4505345');
  oval(253,332,3,2,'#fff9eaaf');
  wash(256,385,45,14,'#b53d5752');
  if (mouth === 'grin' || mouth === 'smile') {
    const grin = mouth === 'grin';
    path(grin ? 'M218 378 Q255 388 294 375 Q257 430 218 378Z' :
      'M226 379 Q256 385 286 377 Q257 415 226 379Z', '#792d42');
    path(grin ? 'M222 380 Q256 389 290 378 Q259 401 222 380Z' :
      'M229 380 Q256 385 282 379 Q255 392 229 380Z', '#fff4ed');
    oval(256, grin ? 397 : 391, grin ? 12 : 8, 3, '#ed8190');
  } else {
    const lip = mouth === 'flat' ? 'M235 383 Q256 381 277 383' :
      mouth === 'cat' ? 'M228 380 Q239 396 256 381 Q273 396 284 380' :
      'M227 381 Q255 393 285 376';
    path(lip, null, '#733041', 3.6);
  }
  path('M248 396 Q256 398 264 395', null, '#ffeadfb0', 3);
  ctx.restore();
}
