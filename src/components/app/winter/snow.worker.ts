import { snowScene, tellSnow, type SnowMessage, type SnowScene } from './snow-scene';

let scene: SnowScene | null = null;

self.onmessage = ({ data }: MessageEvent<SnowMessage>) => {
  if (data.type === 'canvas') scene = snowScene(data.canvas);
  else if (scene) tellSnow(scene, data);
};
