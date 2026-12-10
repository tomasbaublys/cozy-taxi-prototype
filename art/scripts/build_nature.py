"""Nature + life for the cosy pass. One mesh per node, origin at its base (front = -Z) so the
game can GPU-instance them. Chickens are split into three nodes so wings can flap per instance:

  Tree_Oval, Bush, Hedge (2 m along X), Fence (2 m picket segment along X), VegPatch, FlowerBed,
  Flowers_A, Flowers_B, Reeds, Rock, Bridge (deck spans X, road width along Z), Bridge_Rail, StoneWall (2 m segment), Duck,
  Chicken_Body (origin at feet), Chicken_WingL / Chicken_WingR (origin at the shoulder)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lowpoly as lp  # noqa: E402

coll = lp.collection('Nature')

t = lp.Part()
t.cyl(0.16, 1.6, (0, 0.8, 0), 'trunk', segs=6, r2=0.11)
t.ico(1.0, (0, 2.9, 0), 'lime', subdiv=2, scale=(0.8, 1.45, 0.8))
t.build('Tree_Oval', collection=coll)

b = lp.Part()
b.ico(0.62, (0, 0.45, 0), 'leaf2', subdiv=1, scale=(1, 0.8, 1))
b.ico(0.46, (0.5, 0.38, -0.12), 'leaf', subdiv=1)
b.ico(0.42, (-0.45, 0.35, 0.1), 'leaf', subdiv=1)
for x, y, z in ((0.2, 0.8, -0.4), (-0.35, 0.6, -0.4), (0.6, 0.55, -0.4)):
    b.ico(0.07, (x, y, z), 'berry', subdiv=0)
b.build('Bush', collection=coll)

h = lp.Part()
h.box((2.0, 0.85, 0.8), (0, 0.425, 0), 'leaf2', bevel=0.14)
for x in (-0.5, 0.5):
    h.ico(0.36, (x, 0.82, 0), 'leaf', subdiv=0, scale=(1.3, 0.7, 1))
h.build('Hedge', collection=coll)

f = lp.Part()
for x in (-0.96, 0.96):
    f.box((0.1, 0.72, 0.1), (x, 0.36, 0), 'wood')
for y in (0.22, 0.5):
    f.box((2.0, 0.07, 0.04), (0, y, 0.04), 'feather')
for i in range(5):
    f.box((0.13, 0.62, 0.04), (-0.68 + i * 0.34, 0.31, -0.0), 'feather', taper=0.35, taper_z=1.0)
f.build('Fence', collection=coll)

v = lp.Part()
v.box((1.8, 0.16, 0.9), (0, 0.08, 0), 'soil', bevel=0.04)
for i in range(4):
    v.ico(0.17, (-0.6 + i * 0.4, 0.26, -0.2), 'cabbage', subdiv=1, scale=(1, 0.75, 1))
    v.cyl(0.07, 0.24, (-0.6 + i * 0.4, 0.3, 0.22), 'leaf', segs=4, r2=0.01)
    v.box((0.07, 0.05, 0.07), (-0.6 + i * 0.4, 0.18, 0.22), 'carrot')
v.build('VegPatch', collection=coll)

fb = lp.Part()
fb.box((1.6, 0.22, 0.7), (0, 0.11, 0), 'wood', bevel=0.03)
fb.box((1.48, 0.04, 0.58), (0, 0.22, 0), 'soil')
for i, c in enumerate(('pink', 'mustard', 'lavender', 'feather', 'pink', 'mustard')):
    x = -0.6 + i * 0.24
    z = 0.12 if i % 2 else -0.12
    fb.cyl(0.05, 0.22, (x, 0.32, z), 'leaf', segs=3)
    fb.ico(0.1, (x, 0.46, z), c, subdiv=0)
fb.build('FlowerBed', collection=coll)


def flowers(name, cols):
    p = lp.Part()
    spots = ((0, 0), (0.28, 0.12), (-0.24, 0.18), (0.1, -0.26), (-0.2, -0.2))
    for i, (x, z) in enumerate(spots):
        hgt = 0.18 + (i % 3) * 0.05
        p.cyl(0.025, hgt, (x, hgt / 2, z), 'leaf', segs=3)
        p.cyl(0.08, 0.06, (x, hgt + 0.02, z), cols[i % len(cols)], segs=5)
    p.box((0.3, 0.04, 0.12), (0.05, 0.03, 0.02), 'leaf2', rot_y=0.6)
    p.build(name, collection=coll)


flowers('Flowers_A', ('pink', 'feather', 'berry'))
flowers('Flowers_B', ('mustard', 'lavender', 'feather'))

r = lp.Part()
for x, z, hh in ((0, 0, 0.95), (0.15, 0.1, 0.75), (-0.12, 0.08, 0.85), (0.05, -0.14, 0.7)):
    r.cyl(0.05, hh, (x, hh / 2, z), 'reed', segs=3, r2=0.01)
r.cyl(0.04, 0.16, (0.0, 0.88, 0.0), 'trunk', segs=4)
r.build('Reeds', collection=coll)

rk = lp.Part()
rk.ico(0.5, (0, 0.15, 0), 'rock', subdiv=0, scale=(1, 0.6, 0.8))
rk.build('Rock', collection=coll)

# Bridge: plank deck just covering the stream crossing (road runs along X, deck = road width).
br = lp.Part()
L, W = 4.2, 7.0
br.box((L, 0.05, W), (0, 0.025, 0), 'plank')
for i in range(8):
    br.box((0.04, 0.055, W), (-L / 2 + 0.25 + i * 0.53, 0.027, 0), 'trunk')
for xs in (-1, 1):
    br.box((0.18, 0.12, W), (xs * (L / 2 - 0.09), 0.06, 0), 'wood')  # end beams
br.build('Bridge', collection=coll)

# One bridge railing (4.2 m along X, origin at its foot): placed twice in code, drive-through.
rl = lp.Part()
rl.box((L, 0.22, 0.18), (0, 0.11, 0), 'wood', bevel=0.03)
for i in range(4):
    rl.box((0.14, 0.8, 0.14), (-L / 2 + 0.15 + i * (L - 0.3) / 3, 0.4, 0), 'wood', bevel=0.02)
rl.box((L, 0.09, 0.12), (0, 0.78, 0), 'plank', bevel=0.02)
rl.box((L, 0.06, 0.07), (0, 0.5, 0), 'plank')
rl.build('Bridge_Rail', collection=coll)

# Low dry-stone boundary wall (2 m along X, 0.8 deep, origin at its foot): solid map edge.
sw = lp.Part()
sw.box((2.0, 0.62, 0.8), (0, 0.31, 0), 'rock')
# Grey coping stones on top: that is what the top-down camera sees, so it must not read as a path.
sw.box((1.0, 0.14, 0.92), (-0.5, 0.68, 0), 'metal', bevel=0.03)
sw.box((1.0, 0.14, 0.92), (0.5, 0.69, 0), 'slate', bevel=0.03)
for zs in (-1, 1):
    sw.box((0.55, 0.22, 0.06), (-0.45, 0.22, zs * 0.41), 'curb')
    sw.box((0.45, 0.18, 0.06), (0.5, 0.42, zs * 0.41), 'stone')
sw.build('StoneWall', collection=coll)

d = lp.Part()
d.ico(0.22, (0, 0.1, 0), 'wood', subdiv=1, scale=(0.85, 0.6, 1.25))
d.box((0.12, 0.08, 0.14), (0, 0.17, -0.3), 'wood', rot_x=-0.5)
d.ico(0.11, (0, 0.3, 0.2), 'mallard', subdiv=1)
d.box((0.07, 0.035, 0.1), (0, 0.28, 0.32), 'beak')
d.box((0.09, 0.03, 0.09), (0, 0.2, 0.17), 'feather')
d.build('Duck', collection=coll)

c = lp.Part()
c.ico(0.2, (0, 0.3, 0), 'feather', subdiv=1, scale=(0.85, 0.8, 1.1))
c.box((0.18, 0.2, 0.1), (0, 0.42, -0.2), 'feather', rot_x=0.5, taper=0.6)
c.ico(0.11, (0, 0.5, 0.15), 'feather', subdiv=1)
c.box((0.03, 0.08, 0.12), (0, 0.62, 0.14), 'awning')
c.box((0.04, 0.06, 0.04), (0, 0.42, 0.23), 'awning')
c.cyl(0.04, 0.09, (0, 0.49, 0.27), 'beak', segs=4, r2=0.005, axis='Z')
for x in (0.075, -0.075):
    c.box((0.025, 0.03, 0.02), (x, 0.53, 0.23), 'plum')
    c.cyl(0.018, 0.16, (x * 0.8, 0.08, 0), 'beak', segs=3)
    c.box((0.08, 0.02, 0.08), (x * 0.8, 0.01, 0.03), 'beak')
c.build('Chicken_Body', collection=coll)
for name, s in (('Chicken_WingL', 1), ('Chicken_WingR', -1)):
    w = lp.Part()
    w.box((0.05, 0.16, 0.24), (0.165 * s, 0.29, -0.02), 'feather', bevel=0.02, rot_z=0.15 * s)
    w.build(name, pivot=(0.15 * s, 0.36, 0.0), collection=coll)

print('nature tris', {o.name: lp.tri_count([o]) for o in coll.objects})
lp.export(coll, 'nature.glb')
