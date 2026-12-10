"""Trees + street props, one mesh each (origin at the base, front = -Z) for GPU instancing.

  Tree_Round, Tree_Pine, Bench, Lamp, Hydrant, Planter
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lowpoly as lp  # noqa: E402

coll = lp.collection('Props')

t = lp.Part()
t.cyl(0.18, 1.5, (0, 0.75, 0), 'trunk', segs=6, r2=0.13)
t.ico(1.1, (0, 2.1, 0), 'leaf', subdiv=2)
t.ico(0.75, (0.5, 2.75, 0.2), 'leaf', subdiv=1)
t.ico(0.62, (-0.55, 2.45, -0.3), 'leaf2', subdiv=1)
t.build('Tree_Round', collection=coll)

t = lp.Part()
t.cyl(0.15, 0.8, (0, 0.4, 0), 'trunk', segs=6)
for y, r, hgt in ((1.4, 1.15, 1.6), (2.35, 0.88, 1.4), (3.2, 0.58, 1.1)):
    t.cyl(r, hgt, (0, y, 0), 'pine', segs=7, r2=0.02)
t.build('Tree_Pine', collection=coll)

b = lp.Part()
b.box((1.4, 0.08, 0.42), (0, 0.46, 0), 'wood', bevel=0.02)
b.box((1.4, 0.3, 0.06), (0, 0.72, 0.2), 'wood', bevel=0.02, rot_x=-0.15)
for x in (-0.58, 0.58):
    b.box((0.07, 0.46, 0.42), (x, 0.23, 0.02), 'plum')
b.build('Bench', collection=coll)

lm = lp.Part()
lm.cyl(0.16, 0.22, (0, 0.11, 0), 'plum', segs=6)
lm.cyl(0.06, 2.8, (0, 1.5, 0), 'plum', segs=6)
lm.box((0.34, 0.3, 0.34), (0, 3.0, 0), 'window', bevel=0.03)
lm.cyl(0.32, 0.22, (0, 3.25, 0), 'plum', segs=6, r2=0.06)
lm.build('Lamp', collection=coll)

hy = lp.Part()
hy.cyl(0.2, 0.08, (0, 0.04, 0), 'awning', segs=8)
hy.cyl(0.15, 0.5, (0, 0.3, 0), 'awning', segs=8)
hy.ico(0.16, (0, 0.55, 0), 'awning', subdiv=1, scale=(1, 0.7, 1))
hy.cyl(0.055, 0.44, (0, 0.38, 0), 'cream', segs=6, axis='X')
hy.cyl(0.06, 0.1, (0, 0.7, 0), 'cream', segs=6)
hy.build('Hydrant', collection=coll)

pt = lp.Part()
pt.box((0.9, 0.42, 0.9), (0, 0.21, 0), 'terracotta', bevel=0.06, taper=1.08)
pt.ico(0.42, (0, 0.62, 0), 'leaf', subdiv=1, scale=(1, 0.75, 1))
for x, z in ((0.22, -0.2), (-0.2, -0.15), (0.05, 0.25)):
    pt.ico(0.08, (x, 0.88, z), 'pink', subdiv=0)
pt.build('Planter', collection=coll)

print('prop tris', {o.name: lp.tri_count([o]) for o in coll.objects})
lp.export(coll, 'props.glb')
