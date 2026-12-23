import * as THREE from 'three/webgpu';
import { cross, dot, float, normalView, positionView, sign } from 'three/tsl';

// TSL's generated types do not describe chained nodes well, so node values are typed loosely in the render layer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;

/** Normal in view space, bent by a procedural height given in world units. */
export function reliefNormal(height: N, base: N = normalView): N {
  const dx: N = (positionView as N).dFdx(), dy: N = (positionView as N).dFdy();
  const r1: N = cross(dy, base), r2: N = cross(base, dx);
  const det: N = dot(dx, r1);
  const grad: N = (sign(det) as N).mul(height.dFdx().mul(r1).add(height.dFdy().mul(r2)));
  return det.abs().max(float(1e-12)).mul(base).sub(grad).normalize();
}

export function loadTexture(url: string, srgb = false): Promise<THREE.Texture> {
  return new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
