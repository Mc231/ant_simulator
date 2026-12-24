"""Builds Longshadow, an old wolf spider, as rigid, jointed parts and exports glTF.

Blender axes: +Y forward, +Z up; the export turns them into -Z forward, +Y up. 1 unit = 1 mm; the game draws it at a tenth.
Body parts keep their place in the standing body and have their joint in the origin of their object; the segments of legs and palps
begin at their joint and run along local +Y (src/render/spider.ts poses them). Left and right share a shape.
Colour alpha is how much coat grows there: 1 full fur, 0 bare and glossy. The fur itself grows when the game loads (spider-coat.ts).
Run: Blender -b -P tools/blender/spider.py -- <out.glb>
"""
import json, math, os, random, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import creature
from creature import ARGS, CUTICLE, EYE, assert_closed, empty, loft, mix, scene

DARK, BROWN, GREY, PALE, BONE = (.020, .013, .009), (.085, .052, .030), (.150, .122, .092), (.300, .225, .145), (.46, .40, .31)
HORN, CLAW = (.030, .010, .006), (.007, .005, .005)
root = empty("spider")


def bell(x, at, width):
    return math.exp(-((x - at) / width) ** 2)


def clamp(x):
    return max(0.0, min(1.0, x))


def noise(x, y, z=0.0):
    """Smooth and repeatable, about -1 to 1."""
    return (math.sin(x * 1.7 + 1.3 * math.sin(y * 1.1 + z)) + math.sin(y * 2.3 + 1.7 * math.sin(z * 1.9 + x * .7)) + math.sin(z * 1.3 + x * 3.1 + 1.1 * math.sin(y * 2.9))) / 3


def make(name, shape, mat=CUTICLE, at=(0, 0, 0)):
    """@param shape corners in the place they have in the body, triangles, colours with alpha @param at the joint"""
    V, F, C = shape
    me, at = bpy.data.meshes.new(name), Vector(at)
    me.from_pydata([v - at for v in V], [], F)
    me.validate()
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(C):
        col.data[i].color = c
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    scene.collection.objects.link(ob)
    ob.parent, ob.location = root, at
    return ob


def join(*shapes):
    V, F, C = [], [], []
    for v, f, c in shapes:
        F += [tuple(i + len(V) for i in face) for face in f]
        V += [Vector(p) for p in v]
        C += list(c)
    return V, F, C


def tube(points, radii, color, n=7):
    """A closed tapering tube through points."""
    V, F, C = [], [], []
    for i, (p, r) in enumerate(zip(points, radii)):
        d = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        x = d.cross(Vector((.31, .17, .94))).normalized()
        z = x.cross(d)
        for j in range(n):
            a = 2 * math.pi * j / n
            V.append(p + (x * math.cos(a) + z * math.sin(a)) * r)
            C.append(color(i / (len(points) - 1)))
    for i in range(len(points) - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            F.append((a, a + n, b + n, b))
    F += [tuple(range(n)), tuple(range((len(points) - 1) * n, len(points) * n))[::-1]]
    vol = sum(V[f[0]].dot(V[f[1]].cross(V[f[k + 1]])) for f in F for k in range(1, len(f) - 1))
    return (V, F, C) if vol > 0 else (V, [f[::-1] for f in F], C)


# --- Front body: a high, narrow head on a broad chest, with the slit and the rays that mark where the leg muscles sit ---
FOVEA = Vector((0, 2.2))
CARAPACE = [(-1.5, 5.2, .1, .1, .1), (-1.35, 5.2, 1.1, .7, .7), (-.7, 5.1, 2.4, 1.5, 1.3), (.9, 4.9, 3.9, 2.45, 1.8), (2.9, 4.8, 4.55, 2.95, 1.9), (4.8, 4.9, 4.35, 3.05, 1.9),
            (6.6, 5.2, 3.55, 3.25, 1.9), (8.2, 5.5, 3.05, 3.40, 1.8), (9.5, 5.6, 2.85, 3.20, 1.5), (10.3, 5.6, 2.62, 2.65, 1.1), (10.7, 5.5, 2.1, 1.7, .7), (10.85, 5.4, .1, .1, .1)]


def rays(p):
    """0 to 1: how deep in one of the grooves that run from the slit to the edge, and how far out."""
    d = Vector((p.x, p.y)) - FOVEA
    r, a = d.length, math.atan2(abs(d.x), d.y)
    k = max(bell(a, m, .085) for m in (.62, 1.12, 1.62, 2.12, 2.62))
    return k * clamp((r - .6) / .8) * clamp((4.6 - r) / 1.2), r


def carapace_shape(p, u, a):
    q = p.copy()
    if p.z > 4.6:
        k, r = rays(p)
        q.z -= .17 * k + .42 * bell(p.x, 0, .16) * bell(p.y, FOVEA.y, .95)
        # The head stands out from the chest behind a V-shaped furrow.
        q.z -= .20 * bell(p.y - 5.0 - .55 * abs(p.x), 0, .38) * clamp(abs(p.x) / .8)
    # Under the rim the shell turns in sharply.
    rim = bell(p.z, 4.25, .22) * clamp(1.6 - abs(p.y - 4) / 5)
    q.x -= math.copysign(.30 * rim, p.x)
    return q


def carapace_color(p, u, a):
    if p.z < 4.3:                                                                         # breastplate and the skin round the hips
        return (*mix(DARK, BROWN, .4 + .5 * noise(p.x, p.y)), .55)
    band = clamp(1.5 - abs(p.x) / (.75 + .55 * bell(p.y, 4.4, 2.2)) + .25 * noise(p.x * 2, p.y * 2))
    edge = clamp((abs(p.x) - 3.2 + .10 * (p.y - 2.9) ** 2) / .5 + .3 * noise(p.x * 3, p.y * 2)) * (p.y < 7)
    k, r = rays(p)
    c = mix(DARK, BROWN, .55 + .5 * noise(p.x * 1.4, p.y * 1.4, 2))
    c = mix(c, DARK, .8 * k)
    c = mix(c, GREY, .8 * edge)
    c = mix(c, PALE, .85 * band)
    c = mix(c, DARK, bell(p.x, 0, .3) * bell(p.y, FOVEA.y, 1.0))
    if p.y > 9.2:                                                                         # face: pale hairs under and between the eyes
        c = mix(c, BONE, .75 * clamp((6.4 - p.z) / .6) + .4 * bell(p.x, 0, .35))
    scar = bell(p.x + 2.4 + .35 * (p.y - 5.5), 0, .22) * bell(p.y, 5.0, 1.6)              # an old, healed cut without fur
    return (*mix(c, (.16, .09, .055), scar), 1 - .95 * scar)


body = loft(CARAPACE, carapace_color, 90, 92, carapace_shape)
# The thin stalk to the hind body.
stalk = loft([(-3.4, 5.3, .1, .1, .1), (-3.3, 5.3, .7, .6, .6), (-2.0, 5.2, .55, .5, .5), (-.6, 5.1, .75, .7, .7), (-.5, 5.1, .1, .1, .1)], lambda p, u, a: (*DARK, .3), 14, 18)
make("chest", join(body, stalk), at=(0, 3.2, 5.0))
chest = scene.objects["chest"]

# --- Eight eyes: four small ones low in front, two large ones above them, two on the crown that look to the sides ---------------
EYES, V, F, C = [], [], [], []
for s in (-1, 1):
    for size, x, y, z, look in ((.33, .40, 10.9, 6.30, (.05, 1, .02)), (.29, 1.18, 10.7, 6.38, (.30, 1, .05)), (.74, .94, 10.3, 7.48, (.20, 1, .13)), (.64, 1.78, 8.75, 8.35, (.80, .30, .52))):
        look = Vector((look[0] * s, look[1], look[2])).normalized()
        hit, at, n, _ = chest.ray_cast(Vector((x * s, y, z)) - chest.location + look * 3, -look)
        assert hit, "an eye misses the head"
        at = at + chest.location - look * size * .28
        side = look.cross(Vector((0, 0, 1))).normalized()
        up, rings, segs, base = side.cross(look), 12, 22, len(V)
        for i in range(rings + 1):
            t = math.pi * .72 * i / rings
            for j in range(segs):
                a = 2 * math.pi * j / segs
                V.append(at + (look * math.cos(t) + (side * math.cos(a) + up * math.sin(a)) * math.sin(t)) * size)
                # Red: how near the middle of the lens. Green: how large the eye is.
                C.append((max(0, math.cos(t)), size / .74, 0, 1))
        for i in range(rings):
            for j in range(segs):
                a, b = base + i * segs + j, base + i * segs + (j + 1) % segs
                F.append((a, b, b + segs, a + segs))
        F.append(tuple(range(base + rings * segs, base + (rings + 1) * segs)))
        EYES.append((at, size))
vol = sum(V[f[0]].dot(V[f[1]].cross(V[f[k + 1]])) for f in F for k in range(1, len(f) - 1))
make("eyes", (V, F if vol > 0 else [f[::-1] for f in F], C), EYE, at=chest.location)
# No fur on the eyes; a dark, bare ring round each.
col = chest.data.color_attributes["Col"].data
for v in chest.data.vertices:
    for at, size in EYES:
        d = (v.co + chest.location - at).length / size
        if d < 1.45:
            k = clamp((1.45 - d) / .3)
            c = col[v.index].color
            col[v.index].color = (*mix(c[:3], CLAW, k), c[3] * (1 - k))

# --- Hind body: a soft bag with a spear mark in front and paler chevrons behind it, rubbed bald in places --------------------
HIND = [(-1.9, 5.5, .1, .1, .1), (-2.0, 5.5, 1.6, 1.3, 1.2), (-2.7, 5.7, 3.2, 2.7, 2.4), (-4.4, 6.0, 4.85, 4.2, 3.7), (-6.8, 6.2, 5.85, 5.1, 4.5), (-9.4, 6.2, 6.25, 5.35, 4.75),
        (-11.8, 6.0, 5.85, 4.85, 4.4), (-13.9, 5.7, 4.5, 3.7, 3.5), (-15.3, 5.3, 2.8, 2.3, 2.2), (-16.0, 5.0, 1.4, 1.1, 1.1), (-16.2, 4.9, .1, .1, .1)]


def hind_shape(p, u, a):
    q = p.copy()
    if p.z > 7:                                                                           # two rows of small dents where muscles are fixed to the back
        for y in (-5.2, -7.6, -9.8, -11.8):
            q.z -= .22 * bell(abs(p.x), 1.7 - .04 * (y + 9) ** 2, .34) * bell(p.y, y, .34)
    fold = math.sin(p.y * 3.1 + .8 * math.sin(a * 2)) * abs(math.sin(a)) ** 4 * clamp((9 - p.z) / 3)
    c = Vector((0, p.y, 6))
    return q + (q - c).normalized() * (.045 * fold + .07 * noise(p.x * .9, p.y * .9, p.z * .9))


def hind_color(p, u, a):
    n, m = noise(p.x * 1.3, p.y * 1.3, p.z), noise(p.x * 3.4 + 5, p.y * 3.1, p.z * 3)
    c = mix(BROWN, GREY, .55 + .55 * n + .3 * m)
    top = clamp((p.z - 6.8) / 2.2)
    c = mix(c, DARK, .55 * clamp(m * 1.6 - .2))
    # Spear mark, edged dark.
    w = .95 * clamp((p.y + 9.4) / 2.2) ** .5 * (1 - .35 * bell(p.y, -4.6, .7)) if p.y > -9.4 else 0
    spear = clamp((w - abs(p.x)) / .22 + .5) if w else 0
    edge = clamp(1 - abs(abs(p.x) - w - .32) / .38) if w else 0
    c = mix(c, DARK, .85 * edge * top)
    c = mix(c, PALE, .6 * spear * top)
    if p.y < -8.2:                                                                       # chevrons, smaller and smaller
        s = (-8.6 - p.y - abs(p.x) * .62) / 1.45
        k = s - math.floor(s)
        reach = clamp((3.9 + .22 * (p.y + 8.6) - abs(p.x)) / .8)
        c = mix(c, DARK, min(1, 1.5 * bell(k, .74, .20)) * reach * top * (s > 0))
        c = mix(c, BONE, min(1, 1.2 * bell(k, .38, .17)) * reach * top * (s > 0))
    side = clamp((7.4 - p.z) / 2.5)
    c = mix(c, mix(GREY, PALE, .35 + .5 * m), .7 * side)
    c = mix(c, BROWN, .6 * clamp((2.6 - p.z) / 1.2))
    bald = clamp(2.2 - ((p.x - 2.9) ** 2 / 2.4 + (p.y + 6.4) ** 2 / 4.2 + max(0, 9.0 - p.z) ** 2 / 3) * 1.7 + .7 * m) * top
    scar = bell(p.x - 2.5 + .30 * (p.y + 6.5), .0, .16) * bell(p.y, -6.6, 1.5) * top
    c = mix(c, (.052, .032, .023), .8 * bald)
    return (*mix(c, (.21, .13, .085), scar), 1 - max(.72 * bald, .95 * scar))


hind = loft(HIND, hind_color, 100, 96, hind_shape)
parts = [hind]
for s in (-1, 1):
    for x, y, z, l, r, up in ((.85, -15.6, 4.35, 1.75, .46, -.10), (.42, -15.8, 4.75, 1.0, .28, -.02), (.80, -15.6, 5.25, 1.9, .40, .22)):
        a = Vector((x * s, y, z))
        d = Vector((.22 * s, -1, up)).normalized()
        parts.append(tube([a, a + d * l * .3, a + d * l * .62, a + d * l * .66, a + d * l * .94, a + d * l], [r * .9, r, r * .86, r * .66, r * .50, r * .16], lambda t: (*mix(BROWN, GREY, t), .55), 12))
make("hind", join(*parts), at=(0, -1.6, 5.3))

# --- Jaws: thick, furry and dark, with a row of teeth; the fang folds into the groove between them ---------------------------
JAW = 5.0
jaw = loft([(-.4, .1, .1, .1, .1), (-.3, .1, .8, .8, .8), (.5, .22, 1.16, 1.28, 1.1), (1.8, .38, 1.30, 1.42, 1.1), (3.2, .26, 1.20, 1.22, 1.0), (4.3, .05, .96, .90, .85), (4.9, -.05, .62, .52, .55), (5.0, -.05, .1, .1, .1)],
           lambda p, u, a: (*mix(mix(PALE, HORN, u * 2.0 + .25 * noise(p.x * 3, p.y * 2)), CLAW, (p.y - 3.4) / 1.4), clamp(1.35 - p.y / 5.2) * .95), 40, 40)
teeth = [tube([Vector((x, y, -.55)), Vector((x, y + .15, -.95)), Vector((x, y + .26, -1.28))], [.20, .13, .02], lambda t: (*CLAW, 0), 7) for x, y in ((-.34, 4.0), (.34, 4.0), (-.36, 3.4), (.34, 3.35))]
make("jaw", join(jaw, *teeth))
curve = [Vector((0, 2.9 * t, -.95 * math.sin(t * math.pi * .55) * t ** .6)) for t in [i / 14 for i in range(15)]]
make("fang", tube(curve, [.46 * (1 - t) ** .75 * (1 + .25 * bell(t, .08, .1)) + .012 for t in [i / 14 for i in range(15)]], lambda t: (*mix(HORN, CLAW, t * 2.2), 0), 16))


# --- Legs and palps -----------------------------------------------------------------------------------------------------
def spine(at, out, along, length):
    d = (out * .62 + along * .78).normalized()
    return tube([at - out * .1, at + d * length * .35, at + d * length * .75 + along * length * .05, at + d * length + along * length * .10], [.085, .075, .042, .008], lambda t: (*mix((.045, .026, .016), CLAW, t), 0), 5)


def segment(name, length, profile, rings, spines=0, bend=0.0, shade=0.0, segs=26, detail=26, coat=1.0, tips=False):
    """@param profile (share of the length, radius) @param rings dark bands: (middle, half width) as shares of the length"""
    seed = random.random() * 40

    def color(p, u, a):
        t = p.y / length
        n = noise(p.x * 2 + seed, p.y * 1.5, p.z * 2)
        c = mix(GREY, PALE, .35 + .5 * n)
        dark = max((clamp((h - abs(t - m)) / .05 + .5 + .3 * n) for m, h in rings), default=0)
        c = mix(c, DARK, .88 * dark)
        c = mix(c, BROWN, clamp(shade + .45 * clamp(-p.z / profile[len(profile) // 2][1])))
        joint = max(clamp(1 - t / .05), clamp(1 - (1 - t) / .035))                         # bare, shiny skin at the joints
        return (*mix(c, HORN, joint * .7), coat * (1 - .85 * joint))

    rows = [(length * t, bend * math.sin(math.pi * clamp(t)), r, r * 1.06, r * .96) for t, r in profile]
    all_ = [loft(rows, color, detail, segs)]
    for i in range(spines):
        t, a = .16 + .74 * (i + .5 * random.random()) / spines, (i * 2.4 + random.uniform(-.3, .3))
        out = Vector((math.sin(a), 0, math.cos(a)))
        r = next((r0 + (r1 - r0) * (t - t0) / (t1 - t0) for (t0, r0), (t1, r1) in zip(profile, profile[1:]) if t0 <= t <= t1), .5)
        all_.append(spine(Vector((0, length * t, bend * math.sin(math.pi * t))) + out * r * .96, out, Vector((0, 1, 0)), random.uniform(1.5, 2.3) * (.7 + .3 * min(1, r))))
    if tips:                                                                             # two combed claws and a small one, in a dark brush
        for s in (-1, 1):
            all_.append(tube([Vector((s * .13, length - .12, .02)), Vector((s * .20, length + .22, .10)), Vector((s * .24, length + .46, -.06)), Vector((s * .25, length + .54, -.30))], [.10, .085, .05, .008], lambda t: (*CLAW, 0), 7))
    return make(name, join(*all_))


# Lengths of thigh, knee, shin, heel, foot. `LEGS` in src/render/spider.ts reads them from the file.
LEGS = [(8.2, 3.5, 6.6, 6.0, 3.6), (7.8, 3.4, 6.2, 6.0, 3.5), (7.4, 3.1, 5.9, 6.4, 3.4), (9.2, 3.5, 7.9, 8.8, 4.0)]
for i, (femur, patella, tibia, heel, foot) in enumerate(LEGS):
    k = (1.0, .92, .86, .95)[i]
    segment(f"coxa_{i}", 2.7, [(-.10, .1), (-.08, .8 * k), (.12, 1.22 * k), (.5, 1.26 * k), (.72, 1.02 * k), (.80, .98 * k), (.94, 1.05 * k), (1.06, .7 * k), (1.08, .1)], [], shade=.75, detail=18, coat=.7)
    segment(f"femur_{i}", femur, [(-.05, .1), (-.045, .55 * k), (.02, .95 * k), (.18, 1.30 * k), (.42, 1.42 * k), (.72, 1.22 * k), (.92, 1.02 * k), (1.0, .92 * k), (1.035, .55 * k), (1.04, .1)], [(.16, .07), (.48, .08), (.80, .08)], 5, bend=.45, detail=34, segs=30)
    segment(f"patella_{i}", patella, [(-.12, .1), (-.10, .6 * k), (.04, .95 * k), (.35, 1.10 * k), (.75, 1.02 * k), (.98, .86 * k), (1.05, .5 * k), (1.06, .1)], [(.5, .16)], 2, detail=22)
    segment(f"tibia_{i}", tibia, [(-.06, .1), (-.05, .55 * k), (.03, .84 * k), (.20, 1.02 * k), (.55, .94 * k), (.88, .76 * k), (.99, .70 * k), (1.03, .4 * k), (1.035, .1)], [(.18, .09), (.66, .10)], 8, detail=30)
    segment(f"heel_{i}", heel, [(-.05, .1), (-.04, .38 * k), (.03, .55 * k), (.2, .57 * k), (.6, .45 * k), (.94, .38 * k), (1.0, .34 * k), (1.02, .1)], [(.12, .07), (.50, .08), (.92, .07)], 8, detail=28, shade=.15)
    segment(f"foot_{i}", foot, [(-.06, .1), (-.05, .26 * k), (.05, .36 * k), (.4, .38 * k), (.8, .32 * k), (.95, .22 * k), (.98, .1)], [], 0, detail=16, shade=.55, tips=True)
segment("palp_0", 3.6, [(-.05, .1), (-.04, .42), (.1, .66), (.5, .76), (.9, .62), (1.02, .4), (1.03, .1)], [(.45, .12)], 2, bend=.18, detail=20, segs=20)
segment("palp_1", 3.7, [(-.05, .1), (-.04, .40), (.08, .62), (.3, .68), (.42, .56), (.52, .66), (.85, .66), (1.02, .45), (1.03, .1)], [(.2, .08), (.7, .10)], 4, detail=22, segs=20)
segment("palp_2", 3.2, [(-.06, .1), (-.05, .38), (.08, .62), (.40, .80), (.75, .62), (.95, .30), (1.0, .1)], [], 0, detail=18, segs=20, shade=.7)

root["legs"] = json.dumps(LEGS)
bpy.context.view_layer.update()
assert_closed()
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH"}
print("SPIDER triangles", sum(tris.values()), "drawn", sum(n * (2 if any(k in name for k in ("_", "jaw", "fang")) else 1) for name, n in tris.items()), tris)
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_extras=True, export_attributes=True, export_yup=True)
