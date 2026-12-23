import { float, Fn, frameId, mix, rtt, interleavedGradientNoise, Loop, screenCoordinate, screenSize, screenUV, vec2, vec4 } from 'three/tsl';
import type { N } from './tsl-util';

const GOLDEN = 2.39996323;

/**
 * Thin-lens blur by spiral gather. The spiral turns by a different angle per pixel and per frame; the temporal
 * anti-aliasing that runs after it averages the noise into a smooth disc.
 *
 * @param color scene colour texture node
 * @param viewZ function giving linear view depth (positive, world units) at a uv
 * @param focus distance in focus, @param range half-depth of the sharp zone
 * @param aperture blur strength, @param maxRadius largest blur radius as a fraction of the picture height
 * @param TAPS samples per pixel; the cost grows in step with it
 */
export function lensBlur(color: N, viewZ: (uv: N) => N, focus: N, range: N, aperture: N, maxRadius: N, TAPS = 32): N {
  // Signed: negative in front of the focus plane.
  const coc = (z: N): N => {
    const d: N = z.sub(focus);
    const past: N = d.abs().sub(range).max(0);
    return d.sign().mul(past.div(z.max(0.05)).mul(aperture).min(maxRadius));
  };
  // Gathered at half resolution; alpha says how much of the blurred picture covers the sharp one.
  const gathered: N = (rtt as N)(Fn(() => {
    const uv: N = screenUV;
    const aspect: N = (screenSize as N).y.div((screenSize as N).x);
    const cz: N = viewZ(uv).toVar(), cc: N = coc(cz).abs().toVar();
    const spin: N = (interleavedGradientNoise as N)((screenCoordinate as N).add((frameId as N).mod(64).toFloat().mul(5.588238))).mul(6.2831853).toVar();
    const sum: N = (vec4(color.sample(uv).rgb.min(24), 1) as N).div(cc.div(maxRadius).pow(2).mul(TAPS).max(1)).toVar();
    const front: N = float(0).toVar();
    Loop(TAPS, ({ i }: N) => {
      const k: N = float(i).add(0.5).div(TAPS).sqrt();
      const a: N = float(i).mul(GOLDEN).add(spin);
      const r: N = k.mul(maxRadius);
      // Search the full disc, so blurred things in front spread over sharp things behind them.
      const p: N = uv.add((vec2(a.cos().mul(aspect), a.sin()) as N).mul(r));
      const z: N = viewZ(p), sc: N = coc(z).abs();
      // Something behind the centre pixel may not leak over it further than the centre's own blur.
      const reach: N = z.greaterThan(cz.add(range.mul(0.25))).select(sc.min(cc), sc);
      const w: N = reach.sub(r).div(maxRadius.mul(0.12)).add(0.5).clamp(0, 1).div(reach.div(maxRadius).pow(2).mul(TAPS).max(1));
      sum.addAssign((vec4(color.sample(p).rgb.min(24), 1) as N).mul(w));
      front.addAssign(z.lessThan(cz.sub(range.mul(0.25))).select(w, 0));
    });
    const own: N = cc.mul((screenSize as N).y).sub(0.4).div(1.2).clamp(0, 1);
    return vec4(sum.rgb.div(sum.a), own.max(front.mul(1.5).clamp(0, 1)));
  })(), null, null, { resolutionScale: 0.5 });
  // The noise pattern averages out over any 3x3 block, so one small box filter removes what is left of it.
  const texel: N = vec2(2).div(screenSize as N);
  let soft: N = vec4(0);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) soft = soft.add(gathered.sample((screenUV as N).add(texel.mul(vec2(x, y)))));
  soft = soft.div(9);
  return mix(color, vec4(soft.rgb, 1), soft.a);
}
