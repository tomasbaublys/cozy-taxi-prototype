"""Player + 3 passenger variants. Forward = +Z (three), feet at y=0.

Node contract (src/entities/CharacterMesh.ts):
  Player_Body, Player_FootL (origin 0.15,0.06,0.02), Player_FootR (origin -0.15,0.06,0.02)
  Passenger{0,1,2}_Body, Passenger{0,1,2}_Arm (origin = right shoulder -0.36,1.05,0; hangs down)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lowpoly as lp  # noqa: E402

coll = lp.collection('Characters')


def face(p, y, z, skin_shade):
    for x in (0.1, -0.1):
        p.box((0.06, 0.09, 0.03), (x, y + 0.05, z), 'plum')
    p.box((0.08, 0.08, 0.1), (0, y, z + 0.02), skin_shade)


# --- Player: teal sweater, coral cap ---
pl = lp.Part()
pl.cyl(0.34, 0.78, (0, 0.72, 0), 'teal', segs=8, bevel=0.12)
for s in (1, -1):
    pl.box((0.14, 0.48, 0.16), (0.42 * s, 0.76, 0), 'teal', bevel=0.04, rot_z=0.15 * s)
    pl.ico(0.085, (0.46 * s, 0.5, 0), 'skin', subdiv=1)
pl.ico(0.3, (0, 1.38, 0), 'skin', subdiv=1)
face(pl, 1.36, 0.28, 'skin2')
pl.cyl(0.31, 0.16, (0, 1.6, 0), 'coral', segs=8, bevel=0.05)
pl.box((0.4, 0.05, 0.26), (0, 1.55, 0.3), 'coral', bevel=0.02)
pl.build('Player_Body', collection=coll)
for name, x in (('L', 0.15), ('R', -0.15)):
    f = lp.Part()
    f.box((0.17, 0.12, 0.3), (x, 0.06, 0.02), 'plum', bevel=0.04)
    f.build(f'Player_Foot{name}', pivot=(x, 0.06, 0.02), collection=coll)

# --- Passengers ---
VARIANTS = [
    dict(coat='purple', skin='skin2', hair='hair', bag='mustard', style='bob'),
    dict(coat='blue', skin='skin', hair='blonde', bag='coral', style='bun'),
    dict(coat='orange', skin='skin2', hair='plum', bag='mint', style='beanie'),
]
for i, v in enumerate(VARIANTS):
    b = lp.Part()
    for x in (0.13, -0.13):
        b.cyl(0.1, 0.4, (x, 0.2, 0), 'plum', segs=6)
        b.box((0.16, 0.08, 0.24), (x, 0.04, 0.04), 'tire', bevel=0.03)
    b.cyl(0.33, 0.82, (0, 0.76, 0), v['coat'], segs=8, bevel=0.12)
    b.box((0.13, 0.5, 0.13), (0.37, 0.8, 0), v['coat'], bevel=0.03, rot_z=0.12)  # static left arm
    b.ico(0.08, (0.4, 0.52, 0), v['skin'], subdiv=1)
    b.ico(0.29, (0, 1.42, 0), v['skin'], subdiv=1)
    face(b, 1.4, 0.27, v['skin'])
    if v['style'] == 'bob':
        b.box((0.56, 0.16, 0.5), (0, 1.62, -0.04), v['hair'], bevel=0.06)
        b.box((0.52, 0.32, 0.18), (0, 1.45, -0.2), v['hair'], bevel=0.05)
    elif v['style'] == 'bun':
        b.sphere(0.31, (0, 1.5, -0.04), v['hair'], u=8, v=4, scale=(1, 0.62, 1))
        b.ico(0.13, (0, 1.74, -0.14), v['hair'], subdiv=1)
    else:
        b.cyl(0.31, 0.24, (0, 1.62, 0), v['hair'], r2=0.24, segs=8, bevel=0.04)
        b.ico(0.08, (0, 1.79, 0), 'cream', subdiv=1)
    b.box((0.4, 0.3, 0.16), (0, 0.82, -0.36), v['bag'], bevel=0.05)
    b.box((0.06, 0.5, 0.04), (0.2, 1.0, -0.2), 'wood', rot_x=-0.5)
    b.build(f'Passenger{i}_Body', collection=coll)
    a = lp.Part()
    a.box((0.13, 0.5, 0.13), (-0.36, 0.8, 0), v['coat'], bevel=0.03)
    a.ico(0.08, (-0.36, 0.5, 0), v['skin'], subdiv=1)
    a.build(f'Passenger{i}_Arm', pivot=(-0.36, 1.05, 0), collection=coll)

print('character tris', lp.tri_count(coll.all_objects))
lp.export(coll, 'characters.glb')
