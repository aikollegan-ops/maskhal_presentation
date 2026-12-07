/** Load the Three.js view lazily so the first paint does not wait for the 3D library. */
type ViewModule = typeof import('./embeddingView');
let cached: Promise<ViewModule> | null = null;

export function loadEmbeddingView(): Promise<ViewModule> {
  cached ??= import('./embeddingView');
  return cached;
}
