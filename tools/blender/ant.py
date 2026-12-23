"""Builds the Formica rufa worker as rigid, jointed parts and exports glTF.

Blender axes: +Y forward, +Z up; the export turns them into -Z forward, +Y up. 1 unit = 1 mm.
Leg and antenna segments start at their joint and run along local +Y; the game poses them with IK.
Run: Blender -b -P tools/blender/ant.py -- <out.glb> [preview.png] [detail]
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import (ARGS, BLACK, CUTICLE, DARKRED, DETAIL, EYE, LEG, RED, aim, assert_closed, beads, dark_tip, empty,
                      hairs, limb, loft, make, material, mix, scene)

OUT = ARGS[0]
PREVIEW = ARGS[1] if len(ARGS) > 1 and ARGS[1] != "-" else None

BACK = Vector((0, -1, 0))
ant = empty("ant")

# --- Mesosoma: domed pronotum, waist at the metanotal groove, rounded propodeum -------------------------------
meso_rows = [
    (1.42, 0.12, 0.05, 0.05, 0.05), (1.36, 0.12, 0.24, 0.22, 0.20), (1.18, 0.14, 0.41, 0.38, 0.32),
    (0.88, 0.17, 0.585, 0.52, 0.42), (0.52, 0.18, 0.60, 0.56, 0.50), (0.20, 0.13, 0.50, 0.50, 0.52),
    (-0.10, 0.05, 0.435, 0.43, 0.48), (-0.32, 0.01, 0.405, 0.385, 0.45), (-0.56, 0.00, 0.405, 0.405, 0.42),
    (-0.82, -0.05, 0.385, 0.375, 0.36), (-1.05, -0.12, 0.33, 0.30, 0.26), (-1.20, -0.18, 0.17, 0.16, 0.15),
    (-1.24, -0.19, 0.05, 0.05, 0.05)]


def groove(y, at, width, depth):
    return depth * math.exp(-((y - at) / width) ** 2)


def meso_shape(p, u, a):
    c = Vector((0, p.y, 0.05))
    side = abs(math.sin(a))
    d = groove(p.y - 0.16 * math.cos(a), 0.36, 0.030, 0.030) + groove(p.y, -0.31, 0.030, 0.030)
    d += groove(p.y + 0.22 * math.cos(a), -0.42, 0.03, 0.022) * side
    return p + (c - p).normalized() * d


meso = make("mesosoma", *loft(meso_rows, lambda p, u, a: mix(RED, DARKRED, (p.z - 0.42) * 3.6 * (1 if p.y > -0.3 else .5)),
                              96, 72, meso_shape)[:2], CUTICLE,
            loft(meso_rows, lambda p, u, a: mix(RED, DARKRED, (p.z - 0.42) * 3.6 * (1 if p.y > -0.3 else .5)), 96, 72, meso_shape)[2], ant)
hairs("mesosoma_hair", meso, 170, 0.13, BACK * 0.5, 0.0029, meso)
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
hairs("gaster_hair", gaster, 380, 0.16, BACK * 1.1, 0.0029, gaster)
hairs("gaster_down", gaster, 3000, 0.075, BACK * 4.2, 0.0019, gaster)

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
hairs("skull_hair", skull, 110, 0.11, Vector((0, 0.5, 0)), 0.0028, skull, lambda p, n: p.y > 0.1)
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
    e.matrix_local = Matrix.Translation((s * 0.655, 0.60, 0.245)) @ m.to_4x4() @ Matrix.Diagonal((0.160, 0.225, 0.080, 1))

    # Mandible: a curved, toothed blade hinged at the front corner.
    base = Vector((s * 0.36, 1.56, -0.13))
    V, F, C = [], [], []
    n1, n2 = max(8, int(88 * DETAIL)), max(8, int(20 * DETAIL))
    for i in range(n1 + 1):
        t = i / n1
        w = 0.105 + 0.02 * math.sin(math.pi * t) + 0.17 * max(0, t - 0.25) - 0.20 * max(0, t - 0.88) / 0.12
        cx, cy = s * (0.07 * math.sin(math.pi * t) - 0.33 * t ** 1.6), 0.56 * t - 0.16 * t * t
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
# name: hip position, coxa length, femur, tibia, tarsus, rest foot position (relative to the mesosoma)
LEGS = {
    "F": (Vector((0.30, 0.98, -0.16)), 0.62, 1.55, 1.30, 1.45, Vector((2.05, 2.95, -1.55))),
    "M": (Vector((0.34, 0.12, -0.32)), 0.46, 1.65, 1.45, 1.65, Vector((3.05, -0.05, -1.55))),
    "H": (Vector((0.30, -0.62, -0.32)), 0.50, 2.00, 1.95, 2.10, Vector((2.55, -3.35, -1.55))),
}
COXA_DIR = {"F": Vector((0.42, 0.25, -0.86)), "M": Vector((0.62, 0.0, -0.78)), "H": Vector((0.60, -0.36, -0.72))}


rig = {}
for tag, (hip, lc, lf, lt, ls, foot) in LEGS.items():
    for s, side in ((-1, "L"), (1, "R")):
        k = f"{tag}{side}"
        flip = lambda v: Vector((v.x * s, v.y, v.z))
        cr = 0.190 if tag == "F" else 0.150
        coxa = limb("coxa_" + k, lc, [(0, .05), (.06, cr * .8), (.35, cr), (.75, cr * .72), (.96, cr * .5), (1, .04)], lambda p, u, a: mix(RED, DARKRED, u * .8), ant, hair=24)
        fr = 0.125 if tag != "H" else 0.120
        femur = limb("femur_" + k, lf, [(0, .03), (.02, .080), (.09, .088), (.13, .070), (.32, fr), (.62, fr * .86), (.90, .072), (.975, .070), (1.02, .035)],
                     dark_tip(LEG, (0.060, 0.018, 0.008)), ant, bend=0.04, hair=130)
        tibia = limb("tibia_" + k, lt, [(-.02, .030), (.015, .060), (.08, .062), (.16, .054), (.55, .083), (.88, .072), (.98, .062), (1, .02)],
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
    parts = [(0.27, .040, .050)] + [(0.185 - i * .003, .047 + i * .0012, .052 + i * .0012) for i in range(9)] + [(0.20, .060, .058), (0.13, .058, .022)]
    fun = beads("funiculus_" + side, parts, dark_tip((0.10, 0.030, 0.013), (0.05, 0.018, 0.010)), head, hair=520)
    elbow = root + Vector((s * 1.02, 0.86, 0.72)).normalized() * 1.62
    tip = elbow + Vector((s * 0.42, 1.55, -0.95)).normalized() * 2.0
    aim(scape, root, elbow)
    aim(fun, elbow, tip)

ant["rig"] = __import__("json").dumps(rig)
bpy.context.view_layer.update()
assert_closed()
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
