"""Builds a dead dor beetle (Geotrupes) lying with its legs drawn in, and exports glTF. 1 unit = 1 mm.
Run: Blender -b -P tools/blender/beetle.py -- <out.glb>
"""
import math, os, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import ARGS, CUTICLE, aim, assert_closed, beads, empty, hairs, limb, loft, make, mix, scene

SHELL, EDGE = (0.010, 0.012, 0.022), (0.030, 0.016, 0.010)
root = empty("beetle")


def grooves(p, u, a):
    """Lengthwise grooves on the wing cases and the seam between them."""
    if p.z < 0.6:
        return p
    q = p.copy()
    k = abs(math.sin(math.atan2(p.x, p.z) * 11))
    q -= Vector((p.x, 0, p.z)).normalized() * 0.13 * (1 - k) ** 3 * math.sin(math.pi * u)
    q.z -= 0.22 * math.exp(-(p.x / 0.10) ** 2)
    return q


shell = lambda p, u, a: mix(EDGE, SHELL, (p.z + 0.6) * 0.9)
make("elytra", *loft([(-9.2, .6, .1, .1, .1), (-9.0, .7, 1.3, 1.2, 1.0), (-7.6, .9, 3.2, 2.7, 2.0), (-4.6, 1.0, 4.4, 3.7, 2.6), (-1.6, 1.0, 4.6, 3.6, 2.7),
                      (0.4, 1.0, 4.2, 3.1, 2.6), (0.9, 1.0, 3.6, 2.6, 2.3), (1.0, 1.0, .2, .2, .2)], shell, 120, 200, grooves)[:2], CUTICLE,
     loft([(-9.2, .6, .1, .1, .1), (-9.0, .7, 1.3, 1.2, 1.0), (-7.6, .9, 3.2, 2.7, 2.0), (-4.6, 1.0, 4.4, 3.7, 2.6), (-1.6, 1.0, 4.6, 3.6, 2.7),
           (0.4, 1.0, 4.2, 3.1, 2.6), (0.9, 1.0, 3.6, 2.6, 2.3), (1.0, 1.0, .2, .2, .2)], shell, 120, 200, grooves)[2], root)
v, f, c = loft([(0.8, 1.0, .2, .2, .2), (0.9, 1.0, 4.1, 2.9, 2.2), (2.2, 1.0, 4.3, 3.0, 2.2), (3.8, .9, 3.5, 2.3, 1.9), (4.6, .8, 2.3, 1.4, 1.4), (4.7, .8, .2, .2, .2)], shell, 60, 90)
pro = make("pronotum", v, f, CUTICLE, c, root)
hairs("pronotum_hair", pro, 700, 0.7, Vector((0, -0.6, 0)), 0.022, pro, lambda p, n: p.z < 0.6)
v, f, c = loft([(4.3, .6, .2, .2, .2), (4.5, .6, 1.7, 1.0, 1.0), (5.6, .4, 1.8, .8, .8), (6.7, .1, 1.1, .35, .4), (6.9, .1, .1, .1, .1)], shell, 40, 60)
make("beetle_head", v, f, CUTICLE, c, root)
for s, side in ((-1, "L"), (1, "R")):
    for i, (y, ky, fy, reach) in enumerate(((2.6, 5.2, 3.4, 5.2), (-0.6, -0.9, -2.9, 6.2), (-2.6, -4.9, -6.6, 5.8))):
        hip, knee, ankle = Vector((s * 2.2, y, -1.1)), Vector((s * reach, ky, -0.7)), Vector((s * (reach - 2.2), fy, -2.1))
        fem = limb(f"b_femur_{i}{side}", (knee - hip).length, [(0, .3), (.1, .55), (.5, .75), (.9, .5), (1, .2)], shell, root, hair=60, hair_len=.5)
        tib = limb(f"b_tibia_{i}{side}", (ankle - knee).length, [(0, .2), (.1, .35), (.6, .55), (.95, .72), (1, .3)], shell, root, hair=90, hair_len=.6)
        tar = beads(f"b_tarsus_{i}{side}", [(.55, .16, .20)] * 5, shell, root, claws=False)
        aim(fem, hip, knee); aim(tib, knee, ankle); aim(tar, ankle, ankle + Vector((-s * 1.6, -1.6 if i else 1.4, 0.2)))
bpy.context.view_layer.update()
assert_closed()
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_attributes=True, export_yup=True)
