import * as THREE from 'three';

/**
 * Two tiers of textures: 2k loads for everything at start, 8k replaces it on the body in focus (when the device can
 * hold it). Files live in public/textures/{2k,8k}/<name>.webp.
 */
export type Tier = '2k' | '8k';

const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture>>();
let anisotropy = 8;

export function configureTextures(renderer: THREE.WebGLRenderer) {
  anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

/** Whether 8k textures are worth loading on this device. */
export function canUseHiTier(renderer: THREE.WebGLRenderer) {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return renderer.capabilities.maxTextureSize >= 8192 && mem >= 4;
}

export function loadTexture(name: string, tier: Tier, color = true): Promise<THREE.Texture> {
  const key = `${tier}/${name}/${color}`;
  let p = cache.get(key);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}textures/${tier}/${name}.webp`).then((t) => {
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = anisotropy;
      t.wrapS = THREE.RepeatWrapping;
      return t;
    });
    cache.set(key, p);
  }
  return p;
}
