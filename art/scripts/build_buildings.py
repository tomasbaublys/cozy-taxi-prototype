"""Buildings. Every model sits on a stone lot slab that IS its collider footprint
(origin = lot centre at ground). Fronts face -Z (toward the fixed game camera).

  House_A, House_B : 3 x 3 lot
  Shop             : 6 x 6 lot (scaled uniformly for 5x5 / 8x8 lots), front apron z -3..-1.6 for props
  Row_A/B/C        : 2 x 2 lot module, tiled along long thin blocks (windows on -Z and +Z)
  Garage           : 4 x 12 lot (long along Z); roll-up door on the +Z end facing the shop pad
  Garage_Sign      : roof billboard with SHOP letters, origin = board centre (pulsed in code)
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(__file__))
import lowpoly as lp  # noqa: E402

coll = lp.collection('Buildings')
LOT_H = 0.15


def lot(p, w, d, colour='stone'):
    """Lot slab = collider footprint. Lawn for homes; stone (a sidewalk) only for shops."""
    p.box((w, LOT_H, d), (0, LOT_H / 2, 0), colour, bevel=0.04)


def window(p, x, y, z, w=0.5, h=0.45, facing=-1, axis='Z'):
    """Lit window + cream frame on a wall plane (axis Z: wall at z, axis X: wall at x)."""
    if axis == 'Z':
        p.box((w + 0.12, h + 0.12, 0.05), (x, y, z), 'wall')
        p.box((w, h, 0.06), (x, y, z + 0.01 * facing), 'window')
        p.box((w, 0.04, 0.07), (x, y, z + 0.015 * facing), 'cream')
    else:
        p.box((0.05, h + 0.12, w + 0.12), (x, y, z), 'wall')
        p.box((0.06, h, w), (x + 0.01 * facing, y, z), 'window')


def awning_stripes(p, x0, x1, y, z, depth, n, tilt=0.35):
    step = (x1 - x0) / n
    for i in range(n):
        p.box((step, 0.06, depth), (x0 + step * (i + 0.5), y, z), 'awning' if i % 2 == 0 else 'cream', rot_x=-tilt)


# ---------- House A: peach gable cottage ----------
h = lp.Part()
lot(h, 3, 3, 'lawn')
h.box((2.5, 1.9, 2.3), (0, LOT_H + 0.95, 0.1), 'peach', bevel=0.05)
h.box((2.6, 0.22, 2.4), (0, LOT_H + 0.11, 0.1), 'curb')
h.prism(2.5, 1.05, 2.3, (0, LOT_H + 1.9, 0.1), 'terracotta', overhang=0.18)
h.box((0.3, 0.7, 0.3), (0.62, 2.85, 0.55), 'slate', bevel=0.03)
h.box((0.55, 0.95, 0.06), (0.55, LOT_H + 0.5, -1.06), 'wood')
h.box((0.85, 0.06, 0.45), (0.55, 1.3, -1.25), 'awning', rot_x=-0.3)
window(h, -0.55, 1.25, -1.07)
h.box((0.6, 0.12, 0.16), (-0.55, 0.96, -1.14), 'wood')
for dx in (-0.18, 0, 0.18):
    h.ico(0.08, (-0.55 + dx, 1.06, -1.14), 'pink', subdiv=0)
window(h, 0, 2.3, -1.07, w=0.36, h=0.3)
for s in (1, -1):
    window(h, 1.26 * s, 1.25, 0.1, facing=s, axis='X')
h.build('House_A', collection=coll)

# ---------- House B: mint flat-roof with striped awning ----------
h = lp.Part()
lot(h, 3, 3, 'lawn')
h.box((2.6, 2.4, 2.4), (0, LOT_H + 1.2, 0.15), 'mint', bevel=0.05)
h.box((2.75, 0.22, 2.55), (0, LOT_H + 2.45, 0.15), 'slate', bevel=0.04)
h.box((1.0, 0.3, 0.8), (0.5, LOT_H + 2.7, 0.5), 'leaf2', bevel=0.08)
window(h, -0.6, 1.95, -1.07)
window(h, 0.6, 1.95, -1.07)
h.box((1.2, 0.8, 0.06), (-0.45, 0.75, -1.07), 'window')
h.box((1.35, 0.95, 0.05), (-0.45, 0.75, -1.06), 'plum')
h.box((0.5, 0.95, 0.06), (0.75, LOT_H + 0.48, -1.07), 'wood')
awning_stripes(h, -1.3, 1.3, 1.42, -1.3, 0.55, 6)
for s in (1, -1):
    window(h, 1.31 * s, 1.5, 0.15, facing=s, axis='X')
h.build('House_B', collection=coll)

# ---------- Shop: 6x6 corner store ----------
s = lp.Part()
lot(s, 6, 6)
s.box((5.2, 3.2, 4.4), (0, LOT_H + 1.6, 0.6), 'sand', bevel=0.06)
s.box((5.45, 0.32, 4.65), (0, LOT_H + 3.3, 0.6), 'terracotta', bevel=0.06)
s.box((0.9, 0.5, 0.7), (1.5, LOT_H + 3.7, 1.6), 'metal', bevel=0.05)
s.box((3.3, 1.45, 0.05), (-0.6, 1.05, -1.61), 'plum')
s.box((3.1, 1.25, 0.06), (-0.6, 1.05, -1.62), 'window')
s.box((0.06, 1.25, 0.07), (-0.6, 1.05, -1.63), 'plum')
s.box((0.85, 1.5, 0.06), (1.75, LOT_H + 0.75, -1.62), 'wood')
s.box((0.85, 0.05, 0.07), (1.75, LOT_H + 1.2, -1.63), 'mustard')
awning_stripes(s, -2.6, 2.6, 2.15, -2.1, 1.0, 8)
for x in (-1.6, 0, 1.6):
    window(s, x, 2.85, -1.61, w=0.7, h=0.5)
for sx in (1, -1):
    for z in (-0.5, 1.7):
        window(s, 2.61 * sx, 2.0, z, w=0.7, h=0.6, facing=sx, axis='X')
s.build('Shop', collection=coll)

# ---------- Row modules ----------
for name, wall, roof in (('Row_A', 'rose', 'terracotta'), ('Row_B', 'sky', 'slate'), ('Row_C', 'lavender', 'terracotta')):
    r = lp.Part()
    lot(r, 2, 2, 'lawn')
    r.box((1.84, 2.1, 1.7), (0, LOT_H + 1.05, 0), wall, bevel=0.04)
    r.box((1.96, 0.18, 1.82), (0, LOT_H + 2.15, 0), roof, bevel=0.04)
    for zs in (-1, 1):
        z = 0.86 * zs
        window(r, -0.42, 1.55, z, w=0.55, h=0.55, facing=zs)
        r.box((0.5, 0.9, 0.06), (0.45, LOT_H + 0.45, z), 'wood')
        r.box((0.7, 0.05, 0.3), (0.45, 1.15, z + 0.15 * zs), 'awning' if name != 'Row_B' else 'mustard',
              rot_x=0.3 * zs)
    r.build(name, collection=coll)

# ---------- Garage (4 x 12 lot) ----------
g = lp.Part()
lot(g, 4, 12)
BZ0, BZ1 = -5.8, 4.4  # building extent; apron toward the pad (+Z) for tyres
bz, bd = (BZ0 + BZ1) / 2, BZ1 - BZ0
g.box((3.6, 2.9, bd), (0, LOT_H + 1.45, bz), 'wall', bevel=0.05)
g.box((3.7, 0.3, bd + 0.1), (0, LOT_H + 0.15, bz), 'teal')
g.prism(3.6, 0.8, bd, (0, LOT_H + 2.9, bz), 'awning', overhang=0.15)
# Roll-up door (north end) with hazard frame.
g.box((2.6, 2.2, 0.06), (0, LOT_H + 1.1, BZ1 + 0.01), 'metal')
for i in range(5):
    g.box((2.6, 0.05, 0.08), (0, LOT_H + 0.3 + i * 0.42, BZ1 + 0.02), 'plum')
for i in range(6):
    g.box((0.16, 0.37, 0.09), (1.38, LOT_H + 0.2 + i * 0.37, BZ1 + 0.02), 'yellow' if i % 2 else 'plum')
    g.box((0.16, 0.37, 0.09), (-1.38, LOT_H + 0.2 + i * 0.37, BZ1 + 0.02), 'plum' if i % 2 else 'yellow')
# South end (faces camera): window + side door; long sides: window rows.
window(g, -0.6, 1.8, BZ0 - 0.01, w=1.0, h=0.7)
g.box((0.7, 1.4, 0.06), (0.9, LOT_H + 0.7, BZ0 - 0.01), 'wood')
for sx in (1, -1):
    for z in (-4.0, -1.5, 1.0, 3.2):
        window(g, 1.81 * sx, 1.9, z, w=0.9, h=0.6, facing=sx, axis='X')
# Apron clutter: tyre stacks + oil drum.
for x, n in ((1.45, 3), (-1.5, 2)):
    for k in range(n):
        g.cyl(0.32, 0.22, (x, LOT_H + 0.12 + k * 0.23, 5.3), 'tire', segs=8)
g.cyl(0.25, 0.7, (1.5, LOT_H + 0.35, 4.75), 'coral', segs=8)
g.build('Garage', collection=coll)

# ---------- SHOP roof billboard (1.5x the first version) ----------
SIGN_C = (0, 5.6, 2.6)  # board centre (three space)
TILT = math.radians(28)  # lean back so the face points up toward the camera
sg = lp.Part()
for x in (-2.0, 2.0):
    sg.box((0.2, 2.6, 0.2), (x, 3.9, 2.8), 'plum')
sg.box((6.3, 2.25, 0.18), SIGN_C, 'plum', bevel=0.08, rot_x=TILT)
sg.box((5.95, 1.9, 0.1), (SIGN_C[0], SIGN_C[1], SIGN_C[2] - 0.06), 'yellow', rot_x=TILT)
# Letters: Blender font -> mesh, placed in three space facing -Z.
cu = bpy.data.curves.new('ShopText', 'FONT')
cu.body = 'SHOP'
cu.align_x = 'CENTER'
cu.align_y = 'CENTER'
cu.size = 1.5
cu.extrude = 0.04
cu.resolution_u = 2
tobj = bpy.data.objects.new('ShopText', cu)
bpy.context.scene.collection.objects.link(tobj)
deps = bpy.context.evaluated_depsgraph_get()
tme = bpy.data.meshes.new_from_object(tobj.evaluated_get(deps))
bpy.data.objects.remove(tobj, do_unlink=True)
bpy.data.curves.remove(cu)
# text local: x right, y up, +z front -> three: x -> -X, y -> +Y, z -> -Z (rot 180 about Y)
m = (Matrix.Translation((SIGN_C[0], SIGN_C[1], SIGN_C[2] - 0.14)) @ Matrix.Rotation(TILT, 4, 'X')
     @ Matrix.Rotation(math.pi, 4, 'Y'))
sg.mesh(tme, m, 'plum')
bpy.data.meshes.remove(tme)
sg.build('Garage_Sign', pivot=SIGN_C, collection=coll)

print('building tris', {o.name: lp.tri_count([o]) for o in coll.objects})
lp.export(coll, 'buildings.glb')
