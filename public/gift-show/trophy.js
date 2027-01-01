// The cup widens above the badge and hides its top point in the render.
// Extend the gold from each view once at decode time, before any playback.
function point(canvas, x, y, halfWidth, height) {
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, y);
  ctx.lineTo(x, y - height);
  ctx.lineTo(x + halfWidth, y);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(canvas, x - halfWidth, y, halfWidth * 2, 3,
    x - halfWidth, y - height, halfWidth * 2, height);
  ctx.restore();
}

export function finishTrophy(canvas, sheet) {
  if (!sheet) {
    point(canvas, 147, 106, 15, 30);
    return;
  }
  // The sheet turns through half a revolution. The badge goes behind the
  // cup after the side view. Keep the bevel visible as the face turns away.
  const views = [
    [140, 12], [149, 12], [157, 12], [166, 12], [174, 11],
    [182, 11], [189, 10], [196, 10], [202, 9], [208, 8],
    [212, 7], [216, 6], [219, 5], [221, 4], [223, 3],
    [224, 2], [223, 2], [222, 2], [220, 2], [217, 1],
  ];
  views.forEach(([center, radius], frame) => {
    const left = frame % sheet.cols * sheet.w;
    const top = Math.floor(frame / sheet.cols) * sheet.h;
    point(canvas, left + center, top + 74, radius, 24);
  });
}
