"""Builds the brood of Formica rufa, one mesh per stage: egg, larva and cocoon. 1 unit = 1 mm; all lie on the plane z = 0.
Run: Blender -b -P tools/blender/brood.py -- <out.glb>
"""
import math, os, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import ARGS, CUTICLE, assert_closed, hairs, loft, make, mix, scene

# --- Egg: slightly thicker at one end ------------------------------------------------------------------------------
def oval(length, width, blunt, n=9):
    rows = []
    for i in range(n):
        t = -math.cos(math.pi * i / (n - 1))
        r = max(.012, width * math.sqrt(max(0, 1 - t * t)) * (1 + blunt * t))
        rows.append((t * length / 2, width * .97, r, r, r))
    return rows


v, f, c = loft(oval(1.4, .36, .10), lambda p, u, a: (.50, .475, .41), 12, 12)
make("egg", v, f, CUTICLE, c)

# --- Larva: a fat, ringed grub. It lies on its side, and the thin neck bends round to the belly -----------------------
LONG, RINGS = 4.15, 13
girth = [(0, .02), (.05, .26), (.25, .50), (.70, .72), (1.40, .80), (2.10, .70), (2.70, .53), (3.15, .39), (3.50, .315), (3.80, .29), (4.02, .22), (4.15, .03)]


def crease(s):
    """1 in the fold between two rings, 0 on top of a ring."""
    return (1 - abs(math.sin(math.pi * (s / 3.62) * RINGS))) ** 1.7


def bend(p, u, a):
    s = p.y
    # Each ring bulges between two folds; the folds fade on the head.
    fold = crease(s) * (.20 if s < 3.62 else 0) * min(1, s / .3)
    x, z = p.x * (1 - fold), p.z
    # The spine turns faster towards the head.
    cx = cy = t = 0.0
    n = 24
    for i in range(n):
        q = s * (i + .5) / n
        t = .10 + 2.35 * (q / LONG) ** 2.1
        cx += math.sin(t) * s / n
        cy += math.cos(t) * s / n
    t = .10 + 2.35 * (s / LONG) ** 2.1
    side = Vector((math.cos(t), -math.sin(t), 0))
    return Vector((cx, cy, 0)) + side * x + Vector((-.75, -1.5, z))


def skin(p, u, a):
    body = mix((.40, .325, .21), (.47, .41, .295), abs(math.cos(a)))
    gut = math.exp(-((p.y / LONG - .34) / .17) ** 2) * max(0, math.cos(a)) ** 2                          # food shows through as a darker shade
    body = mix(body, (.22, .135, .06), gut * .62)
    if p.y < 3.62:
        body = mix(body, (.24, .165, .085), crease(p.y) * .75)
    return mix(body, (.30, .18, .08), (p.y / LONG - .92) * 14)


rows = [(y, r * .93, r, r, r) for y, r in girth]
v, f, c = loft(rows, skin, 72, 16, bend)
larva = make("larva", v, f, CUTICLE, c)
hairs("larva_hair", larva, 46, .13, Vector((0, 0, .2)), .0055, larva, lambda p, n: n.z > -.3)

# --- Cocoon: spun silk like thin paper, with the dark spot of the last droppings at the hind end --------------------------
def spun(p, u, a):
    q = p.copy()
    k = 1 + .010 * math.sin(p.y * 2.1 + 2 * a) * math.sin(a * 2 + 1) + .006 * math.sin(a * 5 + p.y * 2.3)
    return Vector((q.x * k, q.y, (q.z - .98) * k + .98))


def paper(p, u, a):
    base = mix((.270, .195, .108), (.335, .252, .150), .5 + .5 * math.sin(p.y * 3 + a * 2))
    spot = math.exp(-(math.hypot(p.x * 1.0, p.z - 1.02) / .40) ** 4) 
    end = max(0, min(1, (-2.18 + .10 * math.sin(a * 3 + 1) - p.y) / .30))                        # seen from the side as well, not only from behind
    return mix(base, (.020, .012, .008), end * 1.1)


v, f, c = loft(oval(5.5, 1.0, .07, 13), paper, 34, 24, spun)
make("cocoon", v, f, CUTICLE, c)
bpy.context.view_layer.update()
assert_closed()
print("BROOD triangles", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects})
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_attributes=True, export_yup=True)
