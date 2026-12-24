"""Builds the queen of Formica rufa as rigid, jointed parts and exports glTF.

Same axes, part names and joints as ant.py, so the game moves her with the same code. Units are those of the worker's
script; the game draws her 2.2 times as large (`QUEEN` in src/render/characters.ts), which makes her three workers long.
Run: Blender -b -P tools/blender/queen.py -- <out.glb>
"""
import json, math, os, random, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import creature
from creature import ARGS, BLACK, CUTICLE, EYE, aim, assert_closed, beads, dark_tip, empty, hairs, limb, loft, make, mix, scene

BACK = Vector((0, -1, 0))
# Darker than a worker: only the sides of thorax and head keep some of the red.
RED, DARK, LIMB = (0.062, 0.017, 0.008), (0.014, 0.006, 0.005), (0.048, 0.015, 0.008)
queen = empty("ant")


def bell(x, at, width):
    return math.exp(-((x - at) / width) ** 2)


# --- Thorax: built to carry flight muscles, so the scutum bulges high above the neck -------------------------------
ROWS = [(1.95, -.12, .05, .05, .05), (1.88, -.12, .32, .25, .24), (1.66, -.07, .58, .48, .46), (1.32, 0.0, .86, .90, .70),
        (.86, .05, 1.05, 1.14, .88), (.26, .06, 1.11, 1.20, .95), (-.36, .05, 1.05, 1.17, .93), (-.80, .04, .92, 1.07, .86),
        (-1.14, .02, .80, .88, .76), (-1.48, -.04, .64, .60, .60), (-1.76, -.12, .43, .34, .42), (-1.90, -.16, .22, .16, .20), (-1.94, -.16, .05, .05, .05)]


# Where along the body the wings sat, and how large their roots were.
STUMPS = [(.02, .23), (-.68, .15)]


def thorax_shape(p, u, a):
    top, side = max(0.0, math.cos(a)), abs(math.sin(a))
    d = .050 * bell(p.y - .20 * math.cos(a), 1.20, .035)                                   # pronotum against scutum
    d += .055 * bell(p.y + .10 * (1 - top), -.50, .030) * min(1, top * 2.2)                  # scutum against scutellum
    d += .050 * bell(p.y, -.98, .040) * min(1, top * 2)                                    # behind the scutellum
    d += .035 * bell(p.y + .35 * math.cos(a), .02, .035) * side ** 6                         # slanting seams of the flanks
    d += .035 * bell(p.y - .25 * math.cos(a), -.86, .035) * side ** 4
    if top > .5 and -.4 < p.y < 1.0:
        d += .016 * bell(abs(p.x), .46, .030) + .010 * bell(p.x, 0, .022) * (p.y > .35)       # lines along the scutum
    for y, size in STUMPS:                                                                 # the wall is hollow where the wings sat
        d += (.10 + .22 * size) * bell(math.hypot((p.y - y) / size, (p.z - .66) / size / .62), 0, .85) * side
    d -= .045 * bell(p.y, -.74, .13) * top ** 2                                            # the scutellum swells between its grooves
    c = Vector((0, p.y, .05))
    return p + (c - p).normalized() * d


def thorax_color(p, u, a):
    c = mix(RED, DARK, .25 + (p.z + .25) * 1.4)
    for y in (.02, -.70):                                                                  # paler, worn cuticle round the scars
        c = mix(c, (.052, .020, .010), .9 * bell(p.y, y, .20) * bell(p.z, .62, .16) * abs(math.sin(a)))
    return c


v, f, c = loft(ROWS, thorax_color, 96, 100, thorax_shape)
thorax = make("mesosoma", v, f, CUTICLE, c, queen)
hairs("mesosoma_hair", thorax, 640, .075, BACK * .5, .0024, thorax)


def scar(name, y, size, side):
    """What is left where a wing broke off: a thick socket with a torn, papery edge and a dark hollow."""
    n, V, F, C = 26, [], [], []
    # Radius and height as shares of its size: the outer rings lie under the cuticle, so that the socket grows out of it.
    rings = ((1.75, -.80, (.020, .008, .006)), (1.30, -.02, (.022, .009, .006)), (1.02, .07, (.028, .011, .007)), (.88, .15, (.036, .015, .008)), (.80, .10, (.046, .021, .011)), (.66, -.16, (.016, .007, .005)), (.05, -.34, (.008, .004, .003)))
    lumps = [random.uniform(0, 6.28) for _ in range(3)]
    for k, (r, h, col) in enumerate(rings):
        for j in range(n):
            a = 2 * math.pi * j / n
            torn = random.uniform(-.13, .13) if k in (3, 4) else 0
            r1 = r * (1 + .10 * math.sin(2 * a + lumps[0]) + .07 * math.sin(3 * a + lumps[1]) + .05 * math.sin(5 * a + lumps[2]))
            V.append(Vector((math.cos(a) * r1 * size * .62, math.sin(a) * r1 * size, (h + torn) * size)))
            C.append(col)
    for k in range(len(rings) - 1):
        for j in range(n):
            a, b = k * n + j, k * n + (j + 1) % n
            F.append((a, b, b + n, a + n))
    F += [tuple(range(n))[::-1], tuple(range((len(rings) - 1) * n, len(rings) * n))]
    ob = make(name, V, F, CUTICLE, C, queen)
    # On the wall of the thorax, 58 degrees from its top.
    z = Vector((side * .86, 0, .50)).normalized()
    at = Vector((side * .97, y, .66))
    ring = [q.co for q in thorax.data.vertices if 1.5 * size < math.hypot(q.co.y - y, (q.co.z - .66) / .62) < 2.1 * size and q.co.x * side > .5]
    at += z * (sum((q - at).dot(z) for q in ring) / len(ring) + .06 * size)
    m = Matrix.Identity(3)
    yax = Vector((0, 1, 0))
    m.col[0], m.col[1], m.col[2] = yax.cross(z), yax, z
    ob.matrix_local = Matrix.Translation(at) @ m.to_4x4()


for s, tag in ((-1, "L"), (1, "R")):
    scar("scar_fore_" + tag, *STUMPS[0], s)
    scar("scar_hind_" + tag, *STUMPS[1], s)

# --- Petiole: a high, thick scale ----------------------------------------------------------------------------------
K = 1.25
pet_rows = [(y * K, z * K, w * K, h * K, d * K) for y, z, w, h, d in
            [(0, 0, .02, .02, .02), (-.05, 0, .15, .14, .13), (-.18, 0, .20, .24, .17), (-.28, .04, .33, .52, .20), (-.36, .05, .34, .56, .20), (-.45, 0, .22, .24, .18), (-.60, -.02, .16, .15, .15), (-.64, -.02, .02, .02, .02)]]
v, f, c = loft(pet_rows, lambda p, u, a: mix(RED, DARK, .3 + p.z), 28, 30)
petiole = make("petiole", v, f, CUTICLE, c, queen)
petiole.location = (0, -1.84, -.22)
hairs("petiole_hair", petiole, 26, .09, BACK * .4, .003, petiole)

# --- Gaster: hard plates pushed apart by the eggs inside, pale skin stretched between them ----------------------------
gas_rows = [(.02, 0, .03, .03, .03), (-.05, 0, .20, .20, .20), (-.30, .04, .70, .66, .62), (-.80, .10, 1.20, 1.10, 1.04), (-1.5, .08, 1.52, 1.36, 1.30), (-2.3, .02, 1.58, 1.38, 1.36),
            (-3.1, -.06, 1.36, 1.16, 1.18), (-3.75, -.16, .92, .78, .82), (-4.2, -.24, .45, .38, .42), (-4.42, -.28, .14, .12, .13), (-4.46, -.28, .02, .02, .02)]
# Middle of every strip of skin and half its width. `SKINS` in characters.ts must be the same.
SKINS = [(-1.02, .050), (-1.86, .082), (-2.70, .076), (-3.40, .052), (-3.90, .030)]


def bare(p, a):
    """0 on a plate, 1 on the skin between plates. The skin is widest on the flanks, where back and belly plates part."""
    side = abs(math.sin(a)) ** 3
    y, k = p.y - .07 * math.cos(a) + .012 * math.sin(a * 5 + p.y * 3) + .008 * math.sin(a * 11), 0.0
    for at, half in SKINS:
        k = max(k, min(1.0, max(0.0, (half * (.45 + 1.05 * side) - abs(y - at) + .012) / .062)))
    if -3.9 < p.y < -.55:
        wide = .034 * math.sin(math.pi * (p.y + .55) / -3.35) ** .5
        k = max(k, min(1.0, max(0.0, (wide - abs(abs(a - math.pi) - 1.38)) / .028)))
    return k


def gaster_shape(p, u, a):
    y, out, prev = p.y - .07 * math.cos(a), 0.0, 0.0
    for at, half in SKINS + [(-4.6, 0)]:
        if y > at:
            out = .040 * max(0.0, min(1.0, (prev - y) / (prev - at))) ** 2                     # plates flare towards their hind edge
            break
        prev = at
    c = Vector((0, p.y, .05))
    k = bare(p, a)
    return p + (p - c).normalized() * (out * (1 - k) - .050 * k)


def gaster_color(p, u, a):
    y = p.y - .07 * math.cos(a)
    plate = mix((.022, .008, .006), BLACK, -p.y * .9)
    for at, half in SKINS:
        plate = mix(plate, (.070, .028, .013), .8 * bell(y, at + half * 1.9, .05))                # thin brown hind edges
    return plate                                                                           # the game paints the skin, sharper than corners could


v, f, c = loft(gas_rows, gaster_color, 122, 54, gaster_shape)
gaster = make("gaster", v, f, CUTICLE, c, queen)
gaster.location = (0, -2.56, -.24)
hairs("gaster_hair", gaster, 900, .080, BACK * 1.3, .0024, gaster)

# --- Head: the worker's, darker, with the three simple eyes that only winged ants have --------------------------------
head = empty("head", queen, (0, 1.98, .02))
head_rows = [(-.02, 0, .04, .04, .04), (.03, 0, .34, .22, .22), (.14, .01, .64, .36, .35), (.38, .03, .80, .48, .44), (.70, .04, .83, .52, .46),
             (1.02, .02, .77, .48, .42), (1.32, -.03, .65, .37, .35), (1.55, -.08, .51, .25, .26), (1.68, -.11, .35, .14, .17), (1.72, -.12, .05, .03, .03)]


def head_shape(p, u, a):
    q = p.copy()
    q.y -= .10 * (abs(p.x) / .8) ** 2 * max(0, 1 - p.y / .5)
    if p.z > 0:
        q.z += .035 * bell(p.x, 0, .10) * bell(p.y, 1.40, .22) - .012 * bell(p.x, 0, .03) * bell(p.y, .85, .25)
        for s in (-1, 1):
            q.z += -.075 * bell(p.x, s * .27, .085) * bell(p.y, 1.22, .10) + .040 * bell(p.x, s * .16, .04) * bell(p.y, 1.16, .17)
    return q


v, f, c = loft(head_rows, lambda p, u, a: mix(mix(RED, DARK, .35 + (p.z - .05) * 2.4), (.10, .024, .010), (p.y - 1.25) * 1.6), 56, 58, head_shape)
skull = make("skull", v, f, CUTICLE, c, head)
hairs("skull_hair", skull, 220, .060, Vector((0, .5, 0)), .0024, skull, lambda p, n: p.y > .1)


def ball(name, at, size, rot, segs, rings):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1)
    e = bpy.context.object
    e.name, e.parent = name, head
    e.data.materials.append(EYE)
    for p in e.data.polygons:
        p.use_smooth = True
    e.matrix_local = Matrix.Translation(at) @ rot @ Matrix.Diagonal((*size, 1))


for x, y in ((0, .50), (-.13, .33), (.13, .33)):
    ball("ocellus", (x, y, .505), (.045, .045, .030), Matrix.Identity(4), 10, 6)
for s, tag in ((-1, "L"), (1, "R")):
    n = Vector((s * .80, .10, .52)).normalized()
    m, yax = Matrix.Identity(3), (Vector((0, 1, 0)) - n * n.y).normalized()
    m.col[0], m.col[1], m.col[2] = yax.cross(n), yax, n
    ball("eye_" + tag, (s * .665, .62, .255), (.170, .235, .085), m.to_4x4(), 28, 16)

    V, F, C, n1, n2 = [], [], [], 40, 12
    for i in range(n1 + 1):
        t = i / n1
        w = .110 + .02 * math.sin(math.pi * t) + .17 * max(0, t - .25) - .20 * max(0, t - .88) / .12
        cx, cy = s * (.07 * math.sin(math.pi * t) - .33 * t ** 1.6), .56 * t - .16 * t * t
        tooth = .055 * (1 - (t * 8) % 1) * (.45 < t < .97)
        for j in range(n2):
            a = 2 * math.pi * j / n2
            x, z = math.cos(a), math.sin(a)
            inner = x * s < 0
            V.append(Vector((cx + x * (w * .62 + (tooth if inner else 0)), cy - (.12 * t if inner else 0) * abs(x), z * .078 * (1 - .62 * t) * (1 - .55 * abs(x)) - .05 * t)))
            C.append(mix((.075, .018, .008), (.012, .005, .004), t * (1.4 if inner else .9)))
    for i in range(n1):
        for j in range(n2):
            a, b = i * n2 + j, i * n2 + (j + 1) % n2
            F.append((a + n2, b + n2, b, a))
    F += [tuple(range(n2)), tuple(range(n1 * n2, (n1 + 1) * n2))[::-1]]
    make("mandible_" + tag, V, F, CUTICLE, C, head).location = (s * .36, 1.56, -.13)

# --- Limbs: strong, but short for so large a body ---------------------------------------------------------------------
STAND = -2.27
LEGS = {"F": (Vector((.46, 1.18, -.50)), .82, 1.80, 1.50, 1.55, Vector((2.55, 3.15, STAND)), Vector((.50, .25, -.82))),
        "M": (Vector((.52, .16, -.66)), .66, 1.95, 1.70, 1.80, Vector((3.45, -.05, STAND)), Vector((.70, 0, -.70))),
        "H": (Vector((.46, -.84, -.60)), .72, 2.35, 2.25, 2.20, Vector((3.05, -3.70, STAND)), Vector((.68, -.36, -.64)))}
rig = {}
creature.DETAIL = .64
for tag, (hip, lc, lf, lt, ls, foot, down) in LEGS.items():
    for s, side in ((-1, "L"), (1, "R")):
        k, flip, cr = f"{tag}{side}", lambda v: Vector((v.x * s, v.y, v.z)), .255 if tag == "F" else .215
        coxa = limb("coxa_" + k, lc, [(0, .06), (.06, cr * .8), (.35, cr), (.75, cr * .74), (.96, cr * .5), (1, .05)], lambda p, u, a: mix(RED, DARK, u), queen, hair=5)
        femur = limb("femur_" + k, lf, [(0, .04), (.02, .10), (.09, .112), (.13, .09), (.32, .165), (.62, .142), (.90, .092), (.975, .088), (1.02, .045)], dark_tip(LIMB, DARK), queen, bend=.05, hair=10)
        tibia = limb("tibia_" + k, lt, [(-.02, .040), (.015, .078), (.08, .080), (.16, .068), (.55, .108), (.88, .092), (.98, .078), (1, .02)], dark_tip((.055, .017, .009), LIMB), queen, hair=16)
        tarsus = beads("tarsus_" + k, [(ls * .46, .056, .050), (ls * .18, .050, .047), (ls * .12, .047, .046), (ls * .08, .046, .046), (ls * .16, .038, .052)], lambda p, u, a: (.080, .028, .013), queen, claws=True)
        h, ft = flip(hip), flip(foot)
        way = flip(down).normalized()
        aim(coxa, h, h + way * lc)
        rig[k] = dict(hip=list(h), coxa=lc, femur=lf, tibia=lt, tarsus=ls, foot=list(ft), coxaDir=list(way))
for s, side in ((-1, "L"), (1, "R")):
    limb("scape_" + side, 1.62, [(0, .02), (.015, .064), (.045, .056), (.08, .044), (.45, .060), (.85, .074), (.97, .070), (1, .02)], dark_tip(LIMB, (.07, .022, .010)), head, bend=.05, hair=14)
    beads("funiculus_" + side, [(.27, .043, .053)] + [(.185 - i * .003, .050 + i * .0012, .055 + i * .0012) for i in range(9)] + [(.20, .063, .061), (.13, .061, .022)],
          dark_tip((.075, .024, .011), (.045, .017, .010)), head, hair=24)

queen["rig"] = json.dumps(rig)
bpy.context.view_layer.update()
assert_closed()
tris = {}
for o in scene.objects:
    if o.type == "MESH":
        kind = "hair" if "hair" in o.name else o.name.split("_")[0]
        tris[kind] = tris.get(kind, 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
print("QUEEN triangles", sum(tris.values()), tris)
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_extras=True, export_attributes=True, export_yup=True)
