"""Builds the Formica rufa worker as rigid, jointed parts and exports glTF.

Blender axes: +Y forward, +Z up; the export turns them into -Z forward, +Y up. 1 unit = 1 mm.
Leg and antenna segments start at their joint and run along local +Y; the game poses them with IK.
Run: Blender -b -P tools/blender/ant.py -- <out.glb> [preview.png] [detail]
"""
import math, random, sys
import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT = args[0]
PREVIEW = args[1] if len(args) > 1 and args[1] != "-" else None
DETAIL = float(args[2]) if len(args) > 2 else 1.0
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

RED, DARKRED, BLACK = (0.215, 0.040, 0.012), (0.040, 0.010, 0.006), (0.010, 0.007, 0.006)
LEG = (0.115, 0.030, 0.012)


def material(name, rough, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    if color is None:
        a = m.node_tree.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*color, 1)
    return m


CUTICLE = material("cuticle", 0.33, None)
EYE = material("eye", 0.16, (0.006, 0.005, 0.005))
HAIR = material("hair", 0.45, (0.42, 0.25, 0.10))


def catmull(rows, t):
    """Smooth interpolation of rows of numbers; t runs from 0 to len(rows) - 1."""
    i = min(int(t), len(rows) - 2)
    f = t - i
    p = [rows[max(0, min(len(rows) - 1, j))] for j in (i - 1, i, i + 1, i + 2)]
    return [0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
            for a, b, c, d in zip(*p)]


def mix(a, b, f):
    f = max(0.0, min(1.0, f))
    f = f * f * (3 - 2 * f)
    return tuple(x + (y - x) * f for x, y in zip(a, b))


def make(name, verts, faces, mat, colors=None, parent=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if colors:
        at = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(colors):
            at.data[i].color = (*c, 1)
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


def loft(rows, color, rings=40, segs=36, shape=None):
    """rows: (y, z centre, half width, half height up, half height down). Returns verts, faces, colours, normals."""
    rings, segs = max(4, int(rings * DETAIL)), max(6, int(segs * DETAIL))
    V, F, C = [], [], []
    for r in range(rings + 1):
        # Denser rings at the ends keep the poles round.
        u = 0.5 - 0.5 * math.cos(math.pi * r / rings)
        y, zc, w, hu, hd = catmull(rows, u * (len(rows) - 1))
        for s in range(segs):
            a = 2 * math.pi * s / segs
            x, z = math.sin(a), math.cos(a)
            p = Vector((x * max(w, 0.001), y, zc + z * max(hu if z > 0 else hd, 0.001)))
            if shape:
                p = shape(p, u, a)
            V.append(p)
            C.append(color(p, u, a))
    for r in range(rings):
        for s in range(segs):
            a, b = r * segs + s, r * segs + (s + 1) % segs
            F.append((a, b, b + segs, a + segs))
    F += [tuple(range(segs))[::-1], tuple(range(rings * segs, (rings + 1) * segs))]
    if rows[0][0] > rows[-1][0]:     # outlines drawn front to back need the opposite winding to face outwards
        F = [f[::-1] for f in F]
    return V, F, C


def hairs(name, body, count, length, lean, radius, parent, keep=lambda p, n: True):
    """Tapered three-sided bristles scattered over a mesh by area, leaning backwards or along the limb."""
    if DETAIL < 0.6:
        return
    me = body.data
    polys = [p for p in me.polygons if p.area > 1e-7]
    picks = random.choices(polys, [p.area for p in polys], k=count)
    V, F = [], []
    for p in picks:
        vs = [me.vertices[i].co for i in p.vertices[:4]]
        a, b = random.random(), random.random()
        c = vs[0].lerp(vs[1], a).lerp(vs[-1].lerp(vs[-2], a), b)
        n = p.normal
        if not keep(c, n):
            continue
        L = length * random.uniform(0.55, 1.25)
        flow = lean - n * lean.dot(n)
        d = (n + flow * random.uniform(0.6, 1.3) + Vector([random.gauss(0, 0.16) for _ in range(3)])).normalized()
        side = d.orthogonal().normalized()
        up = d.cross(side)
        base = len(V)
        for k, (t, rad) in enumerate(((0, 1.0), (0.55, 0.62))):
            q = c - n * 0.004 + d * L * t + flow * L * 0.18 * t * t
            for j in range(3):
                an = 2 * math.pi * j / 3
                V.append(q + (side * math.cos(an) + up * math.sin(an)) * radius * rad)
        V.append(c + d * L + flow * L * 0.18)
        for j in range(3):
            k = (j + 1) % 3
            F += [(base + j, base + k, base + 3 + k, base + 3 + j), (base + 3 + j, base + 3 + k, base + 6)]
    make(name, V, F, HAIR, parent=parent)


def empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    scene.collection.objects.link(ob)
    ob.parent, ob.location = parent, loc
    return ob


BACK = Vector((0, -1, 0))
ant = empty("ant")

# --- Mesosoma: domed pronotum, waist at the metanotal groove, rounded propodeum -------------------------------
meso_rows = [
    (1.42, 0.12, 0.05, 0.05, 0.05), (1.36, 0.12, 0.24, 0.22, 0.20), (1.18, 0.14, 0.41, 0.38, 0.32),
    (0.88, 0.17, 0.585, 0.52, 0.42), (0.52, 0.18, 0.60, 0.56, 0.50), (0.20, 0.13, 0.50, 0.50, 0.52),
    (-0.10, 0.05, 0.42, 0.385, 0.48), (-0.32, 0.00, 0.40, 0.33, 0.44), (-0.56, 0.00, 0.43, 0.41, 0.42),
    (-0.82, -0.04, 0.42, 0.41, 0.36), (-1.05, -0.12, 0.33, 0.30, 0.26), (-1.20, -0.18, 0.17, 0.16, 0.15),
    (-1.24, -0.19, 0.05, 0.05, 0.05)]


def groove(y, at, width, depth):
    return depth * math.exp(-((y - at) / width) ** 2)


def meso_shape(p, u, a):
    c = Vector((0, p.y, 0.05))
    side = abs(math.sin(a))
    d = groove(p.y - 0.16 * math.cos(a), 0.36, 0.030, 0.030) + groove(p.y, -0.29, 0.045, 0.045)
    d += groove(p.y + 0.22 * math.cos(a), -0.42, 0.03, 0.022) * side
    return p + (c - p).normalized() * d


meso = make("mesosoma", *loft(meso_rows, lambda p, u, a: mix(RED, DARKRED, (p.z - 0.42) * 3.6 * (1 if p.y > -0.3 else .5)),
                              96, 72, meso_shape)[:2], CUTICLE,
            loft(meso_rows, lambda p, u, a: mix(RED, DARKRED, (p.z - 0.42) * 3.6 * (1 if p.y > -0.3 else .5)), 96, 72, meso_shape)[2], ant)
hairs("mesosoma_hair", meso, 300, 0.14, BACK * 0.5, 0.0042, meso)
hairs("mesosoma_down", meso, 2200, 0.05, BACK * 2.6, 0.0020, meso)

# --- Petiole: upright scale ---------------------------------------------------------------------------------
pet_rows = [(-0.0, 0, .02, .02, .02), (-0.05, 0, .13, .12, .12), (-0.18, 0.0, 0.17, 0.22, 0.14), (-0.28, 0.04, 0.29, 0.50, 0.17),
            (-0.36, 0.05, 0.30, 0.54, 0.17), (-0.45, 0.0, 0.18, 0.22, 0.15), (-0.60, -0.02, 0.13, 0.12, 0.12), (-0.64, -0.02, .02, .02, .02)]
v, f, c = loft(pet_rows, lambda p, u, a: mix(RED, DARKRED, p.z * 1.2), 40, 40)
petiole = make("petiole", v, f, CUTICLE, c, ant)
petiole.location = (0, -1.14, -0.20)
hairs("petiole_hair", petiole, 60, 0.09, BACK * 0.4, 0.004, petiole)

# --- Gaster: overlapping tergites -----------------------------------------------------------------------------
gas_rows = [(0.02, 0, .03, .03, .03), (-0.04, 0.00, 0.17, 0.17, 0.17), (-0.22, 0.05, 0.54, 0.50, 0.44), (-0.60, 0.12, 0.90, 0.80, 0.68),
            (-1.12, 0.13, 1.06, 0.93, 0.78), (-1.66, 0.08, 0.98, 0.83, 0.72), (-2.12, -0.02, 0.72, 0.60, 0.54), (-2.48, -0.12, 0.38, 0.32, 0.31),
            (-2.66, -0.18, 0.14, 0.12, 0.13), (-2.70, -0.19, 0.02, 0.02, 0.02)]
PLATES = [-0.86, -1.42, -1.90, -2.28]


def gaster_shape(p, u, a):
    y = p.y - 0.05 * math.cos(a)
    out = 0.0
    prev = 0.0
    for e in PLATES + [-2.75]:
        if y > e:
            f = max(0.0, (prev - y) / (prev - e))
            out = 0.030 * f ** 1.6     # each plate flares slightly, then steps down to the next one
            break
        prev = e
    c = Vector((0, p.y, 0.05))
    return p + (p - c).normalized() * out


def gaster_color(p, u, a):
    y = p.y - 0.05 * math.cos(a)
    edge = max(groove(y, e + 0.012, 0.030, 1.0) for e in PLATES)
    base = mix(DARKRED, BLACK, (-p.y - 0.1) * 2.2)
    return mix(base, (0.085, 0.036, 0.016), edge * 0.75)


v, f, c = loft(gas_rows, gaster_color, 190, 84, gaster_shape)
gaster = make("gaster", v, f, CUTICLE, c, ant)
gaster.location = (0, -1.72, -0.20)
hairs("gaster_hair", gaster, 900, 0.17, BACK * 1.1, 0.0045, gaster)
hairs("gaster_down", gaster, 2600, 0.085, BACK * 3.2, 0.0028, gaster)

# --- Head: broad behind, tapering to the clypeus ----------------------------------------------------------------
head = empty("head", ant, (0, 1.46, 0.16))
head_rows = [(-0.02, 0.0, .04, .04, .04), (0.03, 0.0, 0.34, 0.20, 0.20), (0.14, 0.01, 0.63, 0.34, 0.33), (0.38, 0.03, 0.79, 0.46, 0.42),
             (0.70, 0.04, 0.82, 0.50, 0.44), (1.02, 0.02, 0.76, 0.46, 0.41), (1.32, -0.03, 0.64, 0.36, 0.34), (1.55, -0.08, 0.50, 0.24, 0.25),
             (1.68, -0.11, 0.34, 0.13, 0.16), (1.72, -0.12, 0.05, 0.03, 0.03)]


def head_shape(p, u, a):
    q = p.copy()
    q.y += 0.10 * (abs(p.x) / 0.8) ** 2 * -1 * max(0, 1 - p.y / 0.5)          # shallow notch behind
    if p.z > 0:
        q.z += 0.035 * math.exp(-(p.x / 0.10) ** 2) * math.exp(-((p.y - 1.40) / 0.22) ** 2)  # clypeal keel
        for s in (-1, 1):
            q.z -= 0.075 * math.exp(-(((p.x - s * 0.27) / 0.085) ** 2 + ((p.y - 1.22) / 0.10) ** 2))  # antennal sockets
            q.z += 0.040 * math.exp(-(((p.x - s * 0.16) / 0.04) ** 2 + ((p.y - 1.16) / 0.17) ** 2))   # frontal carinae
    return q


def head_color(p, u, a):
    c = mix(RED, DARKRED, (p.z - 0.22) * 3.4 * math.exp(-((p.y - 0.62) / 0.52) ** 2) * 1.5)
    return mix(c, (0.17, 0.036, 0.012), (p.y - 1.25) * 1.6)


v, f, c = loft(head_rows, head_color, 110, 96, head_shape)
skull = make("skull", v, f, CUTICLE, c, head)
hairs("skull_hair", skull, 200, 0.12, Vector((0, 0.5, 0)), 0.004, skull, lambda p, n: p.y > 0.1)
hairs("skull_down", skull, 2200, 0.05, Vector((0, 2.6, 0)), 0.0020, skull, lambda p, n: p.y > 0.05)

for s, tag in ((-1, "L"), (1, "R")):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=max(12, int(40 * DETAIL)), ring_count=max(8, int(28 * DETAIL)), radius=1)
    e = bpy.context.object
    e.name = "eye_" + tag
    e.parent = head
    e.data.materials.append(EYE)
    for p in e.data.polygons:
        p.use_smooth = True
    n = Vector((s * 0.80, 0.10, 0.52)).normalized()
    m = Matrix.Identity(3)
    yax = (Vector((0, 1, 0)) - n * n.y).normalized()
    m.col[0], m.col[1], m.col[2] = yax.cross(n), yax, n
    e.matrix_local = Matrix.Translation((s * 0.655, 0.60, 0.245)) @ m.to_4x4() @ Matrix.Diagonal((0.165, 0.225, 0.115, 1))

    # Mandible: a curved, toothed blade hinged at the front corner.
    base = Vector((s * 0.36, 1.56, -0.13))
    V, F, C = [], [], []
    n1, n2 = max(8, int(88 * DETAIL)), max(8, int(20 * DETAIL))
    for i in range(n1 + 1):
        t = i / n1
        w = 0.115 + 0.03 * math.sin(math.pi * t) + 0.10 * t - 0.23 * max(0, t - 0.84) / 0.16
        cx, cy = s * (0.05 * math.sin(math.pi * t) - 0.31 * t ** 1.8), 0.60 * t - 0.09 * t * t
        tooth = 0.060 * (1 - (t * 11) % 1) * (0.45 < t < 0.97)
        th = 0.075 * (1 - 0.62 * t)
        for j in range(n2):
            a = 2 * math.pi * j / n2
            x, z = math.cos(a), math.sin(a)
            inner = x * s < 0
            V.append(Vector((cx + x * (w * 0.62 + (tooth if inner else 0)), cy - (0.12 * t if inner else 0) * abs(x), z * th * (1 - 0.55 * abs(x)) - 0.05 * t)))
            C.append(mix((0.13, 0.028, 0.010), (0.016, 0.006, 0.004), t * 1.4 if inner else t * 0.9))
    for i in range(n1):
        for j in range(n2):
            a, b = i * n2 + j, i * n2 + (j + 1) % n2
            F.append((a + n2, b + n2, b, a))
    F += [tuple(range(n2)), tuple(range(n1 * n2, (n1 + 1) * n2))[::-1]]
    md = make("mandible_" + tag, V, F, CUTICLE, C, head)
    md.location = base
    hairs("mandible_hair_" + tag, md, 45, 0.09, Vector((0, 1.0, -0.2)), 0.0035, md)


# --- Limbs ------------------------------------------------------------------------------------------------------
def limb(name, length, profile, color, parent, bend=0.0, segs=20, rings=26, hair=0, hair_len=0.07):
    rows = [(length * t, bend * math.sin(math.pi * t), r, r * 1.05, r * 0.95) for t, r in profile]
    v, f, c = loft(rows, color, rings, segs)
    ob = make(name, v, f, CUTICLE, c, parent)
    if hair:
        hairs(name + "_hair", ob, hair, hair_len, Vector((0, 1.7, 0)), 0.0032, ob)
    return ob


def beads(name, parts, color, parent, hair=0, claws=False):
    """A chain of short segments (flagellum or tarsus) as one mesh."""
    V, F, C, y = [], [], [], 0.0
    for L, r0, r1 in parts:
        v, f, c = loft([(y - 0.01, 0, r0 * 0.35, r0 * 0.35, r0 * 0.35), (y + L * 0.10, 0, r0 * 0.88, r0 * 0.88, r0 * 0.88), (y + L * 0.5, 0, (r0 + r1) / 2, (r0 + r1) / 2, (r0 + r1) / 2),
                        (y + L * 0.88, 0, r1, r1, r1), (y + L, 0, r1 * 0.40, r1 * 0.40, r1 * 0.40)], color, 10, 14)
        F += [tuple(i + len(V) for i in face) for face in f]
        V += v
        C += c
        y += L
    if claws:
        for s in (-1, 1):
            rows = [(0, 0, .020), (0.05, 0.014, .017), (0.10, 0.0, .011), (0.135, -0.045, .002)]
            n = 7
            b0 = len(V)
            for dy, dz, r in rows:
                for j in range(n):
                    a = 2 * math.pi * j / n
                    V.append(Vector((s * (0.02 + dy * 0.55) + math.cos(a) * r, y - 0.02 + dy, dz + math.sin(a) * r)))
                    C.append((0.05, 0.015, 0.007))
            for i in range(len(rows) - 1):
                for j in range(n):
                    a, b = b0 + i * n + j, b0 + i * n + (j + 1) % n
                    F.append((a + n, b + n, b, a))
    ob = make(name, V, F, CUTICLE, C, parent)
    if hair:
        hairs(name + "_hair", ob, hair, 0.055, Vector((0, 1.9, 0)), 0.0028, ob)
    return ob


# name: hip position, coxa length, femur, tibia, tarsus, rest foot position (relative to the mesosoma)
LEGS = {
    "F": (Vector((0.30, 0.98, -0.16)), 0.62, 1.55, 1.30, 1.45, Vector((2.05, 2.95, -1.55))),
    "M": (Vector((0.34, 0.12, -0.32)), 0.46, 1.65, 1.45, 1.65, Vector((3.05, -0.05, -1.55))),
    "H": (Vector((0.30, -0.62, -0.32)), 0.50, 2.00, 1.95, 2.10, Vector((2.55, -3.35, -1.55))),
}
COXA_DIR = {"F": Vector((0.42, 0.25, -0.86)), "M": Vector((0.62, 0.0, -0.78)), "H": Vector((0.60, -0.36, -0.72))}


def aim(ob, a, b, up=Vector((0, 0, 1))):
    y = (b - a).normalized()
    x = y.cross(up).normalized()
    m = Matrix.Identity(3)
    m.col[0], m.col[1], m.col[2] = x, y, x.cross(y)
    ob.matrix_local = Matrix.Translation(a) @ m.to_4x4()


def dark_tip(base, tip):
    return lambda p, u, a: mix(base, tip, u * 1.2 - 0.3)


rig = {}
for tag, (hip, lc, lf, lt, ls, foot) in LEGS.items():
    for s, side in ((-1, "L"), (1, "R")):
        k = f"{tag}{side}"
        flip = lambda v: Vector((v.x * s, v.y, v.z))
        cr = 0.225 if tag == "F" else 0.185
        coxa = limb("coxa_" + k, lc, [(0, .05), (.06, cr * .8), (.35, cr), (.75, cr * .72), (.96, cr * .5), (1, .04)], lambda p, u, a: mix(RED, DARKRED, u * .8), ant, hair=24)
        fr = 0.125 if tag != "H" else 0.120
        femur = limb("femur_" + k, lf, [(0, .03), (.02, .080), (.09, .088), (.13, .070), (.32, fr), (.62, fr * .86), (.90, .075), (.98, .068), (1, .02)],
                     dark_tip(LEG, (0.060, 0.018, 0.008)), ant, bend=0.04, hair=130)
        tibia = limb("tibia_" + k, lt, [(0, .02), (.02, .060), (.08, .066), (.16, .056), (.55, .083), (.88, .072), (.98, .062), (1, .02)],
                     dark_tip((0.085, 0.024, 0.010), LEG), ant, hair=170)
        tarsus = beads("tarsus_" + k, [(ls * .46, .045, .040), (ls * .18, .040, .038), (ls * .12, .038, .037), (ls * .08, .037, .037), (ls * .16, .030, .042)],
                       lambda p, u, a: (0.12, 0.038, 0.016), ant, hair=170, claws=True)
        # Rest pose: the same two-bone IK the game uses.
        h, ft = flip(hip), flip(foot)
        c1 = h + flip(COXA_DIR[tag]).normalized() * lc
        out = Vector((ft.x - c1.x, ft.y - c1.y, 0)).normalized()
        ankle = ft - out * ls * 0.90 + Vector((0, 0, ls * 0.42))
        d = ankle - c1
        D = min(d.length, (lf + lt) * 0.999)
        ca = (lf * lf + D * D - lt * lt) / (2 * lf * D)
        dn = d.normalized()
        pole = (Vector((0, 0, 1)) - dn * dn.z).normalized()
        knee = c1 + dn * lf * ca + pole * lf * math.sqrt(max(0, 1 - ca * ca))
        aim(coxa, h, c1)
        aim(femur, c1, knee)
        aim(tibia, knee, ankle)
        aim(tarsus, ankle, ft)
        # Tibial spur
        rig[k] = dict(hip=list(h), coxa=lc, femur=lf, tibia=lt, tarsus=ls, foot=list(ft), coxaDir=list(flip(COXA_DIR[tag]).normalized()))

for s, side in ((-1, "L"), (1, "R")):
    root = Vector((s * 0.27, 1.22, 0.33))
    scape = limb("scape_" + side, 1.62, [(0, .02), (.015, .060), (.045, .052), (.08, .040), (.45, .056), (.85, .070), (.97, .066), (1, .02)],
                 dark_tip(LEG, (0.10, 0.028, 0.012)), head, bend=0.05, hair=110)
    parts = [(0.27, .044, .056)] + [(0.175, .049, .056 + i * .0012) for i in range(9)] + [(0.33, .062, .040)]
    fun = beads("funiculus_" + side, parts, dark_tip((0.10, 0.030, 0.013), (0.05, 0.018, 0.010)), head, hair=520)
    elbow = root + Vector((s * 1.02, 0.86, 0.72)).normalized() * 1.62
    tip = elbow + Vector((s * 0.42, 1.55, -0.95)).normalized() * 2.0
    aim(scape, root, elbow)
    aim(fun, elbow, tip)

ant["rig"] = __import__("json").dumps(rig)
bpy.context.view_layer.update()
# Every closed part must face outwards, or the game would show its inside.
for o in scene.objects:
    if o.type == "MESH" and "hair" not in o.name and "down" not in o.name:
        co = [v.co for v in o.data.vertices]
        vol = sum(co[t.vertices[0]].dot(co[t.vertices[1]].cross(co[t.vertices[2]])) for t in (o.data.calc_loop_triangles() or o.data.loop_triangles))
        assert vol > 0, f"{o.name} is inside out ({vol:.4f})"
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH")
print("ANT triangles", tris, "parts", len(scene.objects))
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_extras=True, export_attributes=True, export_yup=True)

if PREVIEW:
    def light(kind, loc, energy, size, color):
        d = bpy.data.lights.new("l", kind)
        d.energy, d.size, d.color = energy, size, color
        o = bpy.data.objects.new("l", d)
        o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)
    light("AREA", (6, 5, 9), 900, 4, (1, .95, .85))
    light("AREA", (-9, -3, 5), 500, 6, (.7, .85, 1))
    g = make("ground", [(-40, -40, -1.58), (40, -40, -1.58), (40, 40, -1.58), (-40, 40, -1.58)], [(0, 1, 2, 3)], material("g", .8, (.32, .29, .24)))
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .55, .6, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .5
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        scene.cycles.device = "GPU"
    except Exception as e:
        print("CPU render", e)
    scene.render.resolution_x, scene.render.resolution_y = 900, 575
    views = {"side": ((13, 1, 2.2), (0, 0, -.3), 70), "front": ((4.6, 9.2, 3.0), (0, .8, 0), 70), "top": ((0.01, 0, 17), (0, 0, 0), 75), "face": ((1.6, 6.6, 1.9), (0, 2.2, .1), 85)}
    for n, (loc, at, lens) in views.items():
        cam.data.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = PREVIEW.replace(".png", f"_{n}.png")
        bpy.ops.render.render(write_still=True)
