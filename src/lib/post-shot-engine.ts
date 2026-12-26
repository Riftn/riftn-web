/** The file that draws the pictures (/public/post-shot/engine.js). The app uses the same one. */

/** Bump here and in public/post-shot/index.html when engine.js changes, so nobody draws with a stale copy. */
export const POST_SHOT_ENGINE = '/post-shot/engine.js?v=1';

export type PostShotFailure = 'restricted' | 'unavailable' | 'photo' | 'long';
export interface PostShot { tokenId: string; comments: unknown[] }

interface PostShotEngine {
  loadShot(tokenId: string, commentId?: string): Promise<PostShot>;
  drawShot(shot: PostShot, options: {
    theme: 'dark' | 'light';
    showPost: boolean;
    frame?: HTMLImageElement;
    labels: { quoteGone: string };
  }): Promise<HTMLCanvasElement>;
  shotBlob(canvas: HTMLCanvasElement): Promise<Blob>;
}

let engine: Promise<PostShotEngine> | null = null;

export function loadPostShotEngine(): Promise<PostShotEngine> {
  if (!engine) {
    // A full address, so the bundler leaves this file in /public alone.
    const url = new URL(POST_SHOT_ENGINE, window.location.origin).href;
    engine = (import(/* @vite-ignore */ url) as Promise<PostShotEngine>).catch((error) => { engine = null; throw error; });
  }
  return engine;
}

export const failureOf = (error: unknown): PostShotFailure => {
  const reason = (error as { reason?: PostShotFailure } | null)?.reason;
  return reason === 'restricted' || reason === 'photo' || reason === 'long' ? reason : 'unavailable';
};
