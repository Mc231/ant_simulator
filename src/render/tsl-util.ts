import * as THREE from 'three/webgpu';
import { cross, dot, float, normalView, positionView, screenCoordinate, sign, smoothstep, uniform } from 'three/tsl';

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

/** Distance up to which plants make way for the view of the ant. */
export const clearing = uniform(0);

/** False for the parts of a plant that stand between the camera and the ant; a fine dither softens the border. */
export function keepsViewClear(): N {
  const p: N = positionView, z: N = p.z.negate(), aside: N = p.xy.length().div(z.max(0.01));
  const keep: N = (smoothstep(clearing as N, (clearing as N).add(0.35), z) as N).max((smoothstep(0.13, 0.27, aside) as N).min(smoothstep(0.7, 1.6, z) as N));
  const c: N = screenCoordinate, noise: N = c.x.mul(0.06711056).add(c.y.mul(0.00583715)).fract().mul(52.9829189).fract();
  return keep.greaterThan(noise.mul(0.98).add(0.01));
}

export function loadTexture(url: string, srgb = false): Promise<THREE.Texture> {
  return new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
