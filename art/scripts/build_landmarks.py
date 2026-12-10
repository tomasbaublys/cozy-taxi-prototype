"""Named town + countryside landmarks, their roof signs, the taxi stand, backdrop hills and the pig.

Buildings: origin = lot centre at ground, front faces -Z, authored at their exact lot size
(the game rotates them to face their road; colliders are the rotated lot).
Signs (Sign_<Id>): separate nodes, origin = board centre, always placed unrotated in game so
the text faces the fixed camera (-Z), leaning back like the garage's SHOP billboard.

  Cafe 6x6, Bakery 6x5, Hospital 9x6, Library 7x7, School 8x8, Station 10x8, PostOffice 7x5,
  Market 10x6, Farm 8x6, Orchard 8x6, Mill 6x6 (+ Mill_Sails, origin = hub, spins on Z),
  Chapel 6x6, TaxiStand (1.6 x 0.8), Hill_A / Hill_B / Mountain (backdrop), Pig (origin at feet)
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(__file__))
import lowpoly as lp  # noqa: E402


coll = lp.collection('Landmarks')
LOT_H = 0.15


def lot(p, w, d, colour='stone'):
    p.box((w, LOT_H, d), (0, LOT_H / 2, 0), colour, bevel=0.04)


def window(p, x, y, z, w=0.6, h=0.5):
    p.box((w + 0.12, h + 0.12, 0.05), (x, y, z), 'wall')
    p.box((w, h, 0.06), (x, y, z - 0.01), 'window')


def body(p, w, d, h, wall, z=0.0, roof=None, roof_h=1.0, flat='slate'):
    """Main block on the lot; gable roof (roof colour) or a flat parapet roof."""
    p.box((w, h, d), (0, LOT_H + h / 2, z), wall, bevel=0.05)
    if roof:
        p.prism(w, roof_h, d, (0, LOT_H + h, z), roof, overhang=0.18)
    else:
        p.box((w + 0.16, 0.22, d + 0.16), (0, LOT_H + h + 0.11, z), flat, bevel=0.04)
    return -d / 2 + z  # front wall z


def door(p, x, fz, w=0.8, h=1.3, colour='wood'):
    p.box((w, h, 0.06), (x, LOT_H + h / 2, fz - 0.02), colour)


def stripes(p, x0, x1, y, z, depth, n, a='awning', b='cream'):
    step = (x1 - x0) / n
    for i in range(n):
        p.box((step, 0.06, depth), (x0 + step * (i + 0.5), y, z), a if i % 2 == 0 else b, rot_x=-0.35)


def text_mesh(body_text, size):
    cu = bpy.data.curves.new('T', 'FONT')
    cu.body = body_text
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.size = size
    cu.extrude = 0.0
    cu.resolution_u = 1
    obj = bpy.data.objects.new('T', cu)
    bpy.context.scene.collection.objects.link(obj)
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    width = obj.dimensions.x
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(cu)
    return me, width


def sign(name, label, board='plum', face='cream', ink='plum', size=0.9, posts=True):
    """Billboard facing -Z, leaning back 28 deg; origin at the board centre."""
    me, tw = text_mesh(label, size)
    w, h = tw + 0.9, size * 1.45
    tilt = math.radians(28)
    s = lp.Part()
    if posts:
        for x in (-w / 2 + 0.4, w / 2 - 0.4):
            s.box((0.14, 1.4, 0.14), (x, -0.85, 0.25), 'plum')
    s.box((w, h, 0.14), (0, 0, 0), board, bevel=0.06, rot_x=tilt)
    s.box((w - 0.25, h - 0.25, 0.08), (0, 0, -0.05), face, rot_x=tilt)
    m = Matrix.Translation((0, 0, -0.1)) @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(math.pi, 4, 'Y')
    s.mesh(me, m, ink)
    bpy.data.meshes.remove(me)
    s.build(name, collection=coll)


# ---------------- Town ----------------
p = lp.Part()  # Cafe 6x6: rose, striped awning, terrace tables
lot(p, 6, 6)
fz = body(p, 5, 4, 2.6, 'rose', z=0.8, roof='terracotta', roof_h=1.1)
window(p, -1.2, 1.3, fz, w=1.4, h=0.9)
door(p, 1.3, fz)
stripes(p, -2.5, 2.5, 2.25, fz - 0.45, 0.9, 8)
for x in (-1.8, 0.2):
    p.cyl(0.32, 0.06, (x, 0.85, -2.3), 'white', segs=8).cyl(0.05, 0.7, (x, 0.5, -2.3), 'plum', segs=5)
    p.cyl(0.75, 0.25, (x, 1.75, -2.3), 'mint', segs=8, r2=0.05)
p.build('Cafe', collection=coll)

p = lp.Part()  # Bakery 6x5: peach, giant loaf on the roof
lot(p, 6, 5)
fz = body(p, 5, 3.6, 2.7, 'peach', z=0.5, roof=None, flat='terracotta')
window(p, -1.2, 1.3, fz, w=1.5, h=0.9)
door(p, 1.3, fz)
stripes(p, -2.5, 2.5, 2.3, fz - 0.4, 0.8, 8, 'mustard', 'cream')
p.ico(0.9, (0, 3.45, 0.6), 'sand', subdiv=1, scale=(1.6, 0.6, 0.8))
for x in (-0.6, 0, 0.6):
    p.box((0.12, 0.08, 0.9), (x, 3.85, 0.6), 'wood', rot_y=0.3)
p.build('Bakery', collection=coll)

p = lp.Part()  # Hospital 9x6: white, two storeys, red cross
lot(p, 9, 6)
fz = body(p, 8, 4.4, 4.0, 'white', z=0.6)
for x in (-3, -1.5, 1.5, 3):
    for y in (1.2, 2.9):
        window(p, x, y, fz, w=0.8, h=0.6)
door(p, 0, fz, w=1.4, h=1.6, colour='sky')
for bx, by, bw, bh in ((0, 3.0, 0.9, 0.3), (0, 3.0, 0.3, 0.9)):
    p.box((bw, bh, 0.08), (bx, by, fz - 0.03), 'post')
p.box((1.2, 0.3, 0.4), (0, LOT_H + 4.35, 0.6), 'post').box((0.4, 0.3, 1.2), (0, LOT_H + 4.36, 0.6), 'post')
p.box((2.4, 0.08, 1.4), (0, 2.0, fz - 0.7), 'sky', rot_x=-0.25)
p.build('Hospital', collection=coll)

p = lp.Part()  # Library 7x7: lavender stone, columns, pediment, steps
lot(p, 7, 7)
fz = body(p, 6, 4.6, 3.0, 'lavender', z=0.8, roof='slate', roof_h=1.2)
for x in (-2.2, -0.75, 0.75, 2.2):
    p.cyl(0.2, 2.9, (x, LOT_H + 1.45, fz - 0.6), 'wall', segs=6)
p.box((6.2, 0.25, 1.0), (0, LOT_H + 3.0, fz - 0.45), 'wall')
p.prism(6.2, 0.8, 1.0, (0, LOT_H + 3.12, fz - 0.45), 'wall')
for i in range(3):
    p.box((3.4 - i * 0.4, 0.15, 0.45), (0, LOT_H + 0.07 + i * 0.15, fz - 1.4 + i * 0.3), 'stone')
door(p, 0, fz, w=1.0, h=1.6, colour='trim')
p.build('Library', collection=coll)

p = lp.Part()  # School 8x8: mustard, bell tower, playground
lot(p, 8, 8, 'lawn')
fz = body(p, 7, 4.2, 3.0, 'mustard', z=1.4, roof='terracotta', roof_h=1.2)
for x in (-2.4, -0.9, 2.4):
    window(p, x, 1.6, fz, w=0.9, h=0.8)
door(p, 0.9, fz, colour='blue')
p.box((1.2, 1.6, 1.2), (0, LOT_H + 4.6, 1.4), 'wall', bevel=0.05)
p.cyl(0.3, 0.45, (0, LOT_H + 4.5, 0.75), 'yellow', segs=8, r2=0.15)
p.prism(1.4, 0.9, 1.4, (0, LOT_H + 5.4, 1.4), 'awning')
for x in (-3.0, -1.6):
    p.box((0.1, 1.4, 0.1), (x, 0.85, -2.6), 'blue')
p.box((1.6, 0.1, 0.1), (-2.3, 1.55, -2.6), 'blue')
p.box((0.6, 0.06, 1.4), (2.2, 0.6, -2.7), 'coral', rot_x=0.4)
p.build('School', collection=coll)

p = lp.Part()  # Station 10x8: teal, platform canopy, clock
lot(p, 10, 8)
fz = body(p, 7, 3.4, 3.2, 'teal', z=1.6, roof='slate', roof_h=1.0)
for x in (-2.4, -0.8, 2.4):
    window(p, x, 1.6, fz, w=0.9, h=0.9)
door(p, 0.8, fz, w=1.1, h=1.7)
for x in (-4.2, -1.4, 1.4, 4.2):
    p.box((0.16, 2.6, 0.16), (x, LOT_H + 1.3, -2.8), 'plum')
p.box((9.6, 0.15, 2.0), (0, LOT_H + 2.7, -2.4), 'awning', rot_x=-0.08)
p.cyl(0.55, 0.12, (0, LOT_H + 3.9, fz - 0.07), 'white', segs=12, axis='Z')
p.box((0.06, 0.4, 0.05), (0, LOT_H + 4.0, fz - 0.15), 'plum').box((0.3, 0.06, 0.05), (0.12, LOT_H + 3.9, fz - 0.15), 'plum')
for z in (3.3, 3.8):
    p.box((10, 0.08, 0.12), (0, LOT_H + 0.05, z), 'metal')
p.build('Station', collection=coll)

p = lp.Part()  # Post Office 7x5: post red, navy trim, post box
lot(p, 7, 5)
fz = body(p, 6, 3.4, 2.8, 'post', z=0.5, roof=None, flat='navy')
window(p, -1.6, 1.4, fz, w=1.5, h=0.9)
door(p, 1.4, fz, w=0.9, h=1.5, colour='navy')
p.box((6.1, 0.35, 0.08), (0, 2.55, fz - 0.03), 'navy')
p.box((1.1, 0.7, 0.06), (0, 2.0, fz - 0.05), 'cream').box((1.1, 0.06, 0.07), (0, 2.05, fz - 0.07), 'post', rot_z=0.55)
p.box((1.1, 0.06, 0.07), (0, 2.05, fz - 0.07), 'post', rot_z=-0.55)
p.cyl(0.3, 1.0, (2.7, 0.65, -2.1), 'post', segs=8).sphere(0.3, (2.7, 1.15, -2.1), 'post', u=8, v=4)
p.build('PostOffice', collection=coll)

p = lp.Part()  # Market 10x6: three striped stalls with produce
lot(p, 10, 6)
p.box((9.4, 2.4, 1.6), (0, LOT_H + 1.2, 2.0), 'sand', bevel=0.05)
p.box((9.6, 0.2, 1.8), (0, LOT_H + 2.5, 2.0), 'terracotta')
for i, (x, a) in enumerate(((-3.1, 'awning'), (0, 'green'), (3.1, 'blue'))):
    for dx in (-1.25, 1.25):
        p.box((0.12, 2.0, 0.12), (x + dx, LOT_H + 1.0, -1.3), 'wood')
    stripes(p, x - 1.4, x + 1.4, 2.15, -1.0, 1.7, 6, a, 'cream')
    p.box((2.6, 0.7, 1.0), (x, LOT_H + 0.35, -1.0), 'wood')
    for k in range(5):
        col = ('carrot', 'berry', 'lime', 'cabbage', 'orange')[(k + i) % 5]
        p.ico(0.2, (x - 0.9 + k * 0.45, LOT_H + 0.82, -1.0), col, subdiv=0)
p.build('Market', collection=coll)

# ---------------- Countryside ----------------
p = lp.Part()  # Farm 8x6: red barn + silo
lot(p, 8, 6, 'soil')
fz = body(p, 5, 4.4, 2.8, 'barn', z=0.6, roof='slate', roof_h=1.6)
p.box((1.8, 2.0, 0.06), (-0.4, LOT_H + 1.0, fz - 0.02), 'wood')
for r in (0.82, -0.82):
    p.box((2.5, 0.1, 0.08), (-0.4, LOT_H + 1.0, fz - 0.05), 'white', rot_z=r)
p.box((0.7, 0.7, 0.06), (-0.4, 3.3, fz - 0.03), 'white')
p.cyl(0.9, 4.2, (3.1, LOT_H + 2.1, 1.2), 'stone', segs=8).sphere(0.9, (3.1, LOT_H + 4.2, 1.2), 'metal', u=8, v=4)
p.build('Farm', collection=coll)

p = lp.Part()  # Orchard 8x6: shed + fruit trees + crates
lot(p, 8, 6, 'lawn')
fz = body(p, 2.6, 2.2, 1.9, 'wood', z=1.6, roof='terracotta', roof_h=0.8)
door(p, 0, fz, w=0.8, h=1.3, colour='trim')
for x, z in ((-2.9, -1.5), (-2.9, 1.5), (2.9, -1.5), (2.9, 1.5)):
    p.cyl(0.14, 1.1, (x, 0.7, z), 'trunk', segs=5)
    p.ico(0.95, (x, 1.85, z), 'leaf', subdiv=1, scale=(1, 0.85, 1))
    for a in range(4):
        p.ico(0.13, (x + 0.7 * math.cos(a * 1.6), 1.8 + 0.25 * (a % 2), z - 0.7 * math.sin(a * 1.6 + 0.4)), 'coral', subdiv=0)
for x in (-0.9, 0.9):
    p.box((0.7, 0.45, 0.5), (x, LOT_H + 0.22, -1.6), 'plank').ico(0.14, (x, 0.6, -1.6), 'coral', subdiv=0)
p.build('Orchard', collection=coll)

p = lp.Part()  # Mill 6x6: tapered tower + cap (sails are their own node)
lot(p, 6, 6, 'soil')
p.cyl(1.7, 4.6, (0, LOT_H + 2.3, 0.6), 'wall', segs=8, r2=1.15)
p.cyl(1.35, 1.3, (0, LOT_H + 5.2, 0.6), 'terracotta', segs=8, r2=0.2)
door(p, 0, -1.0, w=0.8, h=1.3)
window(p, 0, 3.0, -0.75, w=0.4, h=0.5)
for x in (-1.9, 1.9):
    p.box((0.9, 0.6, 0.6), (x, LOT_H + 0.3, -2.0), 'sand', bevel=0.08)
p.build('Mill', collection=coll)
HUB = (0, 4.7, -0.75)
sl = lp.Part()
sl.cyl(0.22, 0.5, HUB, 'wood', segs=6, axis='Z')
for k in range(4):
    a = k * math.pi / 2
    cx, cy = math.cos(a) * 1.55, math.sin(a) * 1.55
    sl.box((3.0, 0.12, 0.08), (HUB[0] + cx, HUB[1] + cy, HUB[2] - 0.2), 'wood', rot_z=a)
    ox, oy = -math.sin(a) * 0.32, math.cos(a) * 0.32
    sl.box((2.4, 0.55, 0.04), (HUB[0] + cx * 1.05 + ox, HUB[1] + cy * 1.05 + oy, HUB[2] - 0.25), 'cream', rot_z=a)
sl.build('Mill_Sails', pivot=HUB, collection=coll)

p = lp.Part()  # Chapel 6x6: white, steeple, round window
lot(p, 6, 6, 'lawn')
fz = body(p, 3.6, 4.6, 2.8, 'white', z=0.6, roof='slate', roof_h=1.6)
door(p, 0, fz, w=0.9, h=1.6, colour='trim')
p.cyl(0.4, 0.06, (0, 2.6, fz - 0.03), 'window', segs=8, axis='Z')
p.box((1.2, 2.2, 1.2), (0, LOT_H + 3.6, fz + 0.7), 'white', bevel=0.04)
p.cyl(0.85, 2.0, (0, LOT_H + 5.7, fz + 0.7), 'slate', segs=4, r2=0.02, rot_y=math.pi / 4)
p.box((0.08, 0.6, 0.08), (0, LOT_H + 7.0, fz + 0.7), 'mustard').box((0.36, 0.08, 0.08), (0, LOT_H + 7.1, fz + 0.7), 'mustard')
p.build('Chapel', collection=coll)

# ---------------- Signs ----------------
SIGNS = {
    'Cafe': ('CAFÉ', 'trim', 'pink'), 'Bakery': ('BAKERY', 'trim', 'sand'), 'Hospital': ('HOSPITAL', 'post', 'white'),
    'Library': ('LIBRARY', 'plum', 'lavender'), 'School': ('SCHOOL', 'blue', 'yellow'), 'Station': ('STATION', 'plum', 'mint'),
    'PostOffice': ('POST OFFICE', 'navy', 'cream'), 'Market': ('MARKET', 'leaf2', 'cream'), 'Farm': ('FARM', 'barn', 'cream'),
    'Orchard': ('ORCHARD', 'leaf2', 'cream'), 'Mill': ('MILL', 'wood', 'cream'), 'Chapel': ('CHAPEL', 'slate', 'cream'),
}
for key, (label, board, face) in SIGNS.items():
    sign(f'Sign_{key}', label, board=board, face=face)
sign('Sign_Taxi', 'TAXI', board='plum', face='yellow', size=0.55, posts=False)

# Taxi stand: post with a TAXI board (the board itself is Sign_Taxi), bench, yellow kerb.
p = lp.Part()
p.box((0.12, 2.0, 0.12), (0, 1.0, 0.2), 'plum')
p.box((1.4, 0.12, 0.45), (-0.2, 0.45, 0.3), 'wood').box((0.08, 0.4, 0.08), (-0.75, 0.22, 0.3), 'plum')
p.box((0.08, 0.4, 0.08), (0.35, 0.22, 0.3), 'plum')
p.box((1.8, 0.1, 0.2), (-0.2, 0.05, -0.2), 'yellow')
p.build('TaxiStand', collection=coll)

# ---------------- Backdrop + animals ----------------
p = lp.Part()
p.ico(1.0, (0, 0, 0), 'hill', subdiv=2, scale=(14, 6, 10))
p.ico(1.0, (6, 0.5, 3), 'hill2', subdiv=1, scale=(8, 5, 7))
p.build('Hill_A', collection=coll)
p = lp.Part()
p.ico(1.0, (0, 0, 0), 'hill2', subdiv=1, scale=(10, 8, 9))
p.cyl(0.8, 3, (-3, 7.5, -2), 'pine', segs=5, r2=0.05).cyl(0.7, 2.6, (2.5, 6.5, -3), 'pine', segs=5, r2=0.05)
p.build('Hill_B', collection=coll)
p = lp.Part()
p.cyl(16, 26, (0, 13, 0), 'rockgrey', segs=7, r2=1.5)
p.cyl(6.3, 6.5, (0, 22.8, 0), 'snow', segs=7, r2=1.2)
p.build('Mountain', collection=coll)

p = lp.Part()
p.sphere(0.42, (0, 0.5, 0), 'pigpink', u=8, v=5, scale=(0.85, 0.8, 1.2))
p.cyl(0.17, 0.12, (0, 0.52, -0.52), 'snout', segs=6, axis='Z')
for x in (-0.06, 0.06):
    p.box((0.04, 0.05, 0.02), (x, 0.52, -0.59), 'plum')
for x in (-0.16, 0.16):
    p.box((0.13, 0.14, 0.05), (x, 0.82, -0.32), 'snout', rot_x=0.5, rot_z=0.4 * (1 if x > 0 else -1))
    p.box((0.05, 0.05, 0.04), (x * 0.9, 0.66, -0.47), 'plum')
for x, z in ((-0.2, -0.28), (0.2, -0.28), (-0.2, 0.3), (0.2, 0.3)):
    p.cyl(0.08, 0.26, (x, 0.13, z), 'pigpink', segs=5)
p.cyl(0.05, 0.12, (0, 0.62, 0.52), 'snout', segs=4, axis='Z')
p.build('Pig', collection=coll)

print('landmark tris', {o.name: lp.tri_count([o]) for o in coll.objects})
lp.export(coll, 'landmarks.glb')
