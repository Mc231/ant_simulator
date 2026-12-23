"""Shared building blocks for the creature scripts. Blender axes: +Y forward, +Z up; 1 unit = 1 mm."""
import math, random, sys
import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
DETAIL = float(ARGS[2]) if len(ARGS) > 2 else 1.0
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

RED, DARKRED, BLACK = (0.165, 0.036, 0.012), (0.026, 0.009, 0.006), (0.010, 0.007, 0.006)
LEG = (0.070, 0.021, 0.010)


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
        L = length * random.choice((0.45, 0.7, 0.9, 1.0, 1.35)) * random.uniform(0.85, 1.15)
        flow = lean - n * lean.dot(n)
        d = (n + flow * random.uniform(0.6, 1.3) + Vector([random.gauss(0, 0.16) for _ in range(3)])).normalized()
        side = d.orthogonal().normalized()
        up = d.cross(side)
        base = len(V)
        for k, (t, rad) in enumerate(((0, 1.0), (0.38, 0.80), (0.72, 0.50))):
            q = c - n * 0.004 + d * L * t + (flow * 0.22 - n * 0.16) * L * t * t
            for j in range(3):
                an = 2 * math.pi * j / 3
                V.append(q + (side * math.cos(an) + up * math.sin(an)) * radius * rad)
        V.append(c + d * L + (flow * 0.22 - n * 0.16) * L)
        for j in range(3):
            k = (j + 1) % 3
            F += [(base + j, base + k, base + 3 + k, base + 3 + j), (base + 3 + j, base + 3 + k, base + 6 + k, base + 6 + j), (base + 6 + j, base + 6 + k, base + 9)]
    make(name, V, F, HAIR, parent=parent)


def empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    scene.collection.objects.link(ob)
    ob.parent, ob.location = parent, loc
    return ob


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
        v, f, c = loft([(y - 0.012, 0, r0 * 0.84, r0 * 0.84, r0 * 0.84), (y + L * 0.10, 0, r0 * 0.96, r0 * 0.96, r0 * 0.96), (y + L * 0.5, 0, (r0 + r1) / 2, (r0 + r1) / 2, (r0 + r1) / 2),
                        (y + L * 0.90, 0, r1, r1, r1), (y + L, 0, r1 * 0.88, r1 * 0.88, r1 * 0.88)], color, 10, 14)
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


def aim(ob, a, b, up=Vector((0, 0, 1))):
    y = (b - a).normalized()
    x = y.cross(up).normalized()
    m = Matrix.Identity(3)
    m.col[0], m.col[1], m.col[2] = x, y, x.cross(y)
    ob.matrix_local = Matrix.Translation(a) @ m.to_4x4()


def dark_tip(base, tip):
    return lambda p, u, a: mix(base, tip, u * 1.2 - 0.3)


def assert_closed():
    """Every closed part must face outwards, or the game would show its inside."""
    for o in scene.objects:
        if o.type == "MESH" and "hair" not in o.name and "down" not in o.name:
            co = [v.co for v in o.data.vertices]
            vol = sum(co[t.vertices[0]].dot(co[t.vertices[1]].cross(co[t.vertices[2]])) for t in (o.data.calc_loop_triangles() or o.data.loop_triangles))
            assert vol > 0, f"{o.name} is inside out ({vol:.4f})"
