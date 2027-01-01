// Vertical motion only. Walking still resolves every horizontal collision.
export function createJump() {
  let height = 0, speed = 0;
  return {
    start() {
      if (!height && !speed) speed = 4;
    },
    step(dt: number, clearance: number) {
      if (!height && !speed) return 0;
      height += speed * dt - 6 * dt * dt;
      speed -= 12 * dt;
      if (height >= clearance) {
        height = clearance;
        speed = Math.min(0, speed);
      }
      if (height <= 0) height = speed = 0;
      return height;
    },
  };
}
