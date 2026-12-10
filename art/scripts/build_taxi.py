"""Cosy retro cab: tall upright cabin, rounded bonnet + mudguards, big round headlamps, chrome
grille, roof TAXI lamp. Original design (no brands). Same footprint as the greybox
(~1.84 x 3.7, wheels r=0.38 at x±0.92, z=1.2/-1.15).

Node contract used by src/entities/TaxiMesh.ts:
  Taxi_Body, Taxi_Lights (glow), Taxi_Sign (origin = sign centre), Taxi_Spoiler (origin = mount
  point on the boot), Taxi_Scoop (origin = centre), Taxi_Wheel_{FL,FR,RL,RR} (origin = wheel
  centre, axle along X) each with child Taxi_Hub_*.
"""
import math
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, __import__('os').path.dirname(__file__))
import lowpoly as lp  # noqa: E402

coll = lp.collection('Taxi')

body = lp.Part()
# Rounded lower body, narrower than the mudguards.
body.box((1.6, 0.5, 3.46), (0, 0.7, 0.02), 'butter', bevel=0.21, segs=3)
# Domed bonnet hump between the front mudguards.
body.box((1.2, 0.3, 1.25), (0, 0.98, 1.15), 'butter', bevel=0.14, segs=3, taper=0.8)
# Front + rear mudguards: soft rounded humps over each wheel.
for x in (0.76, -0.76):
    body.sphere(0.36, (x, 0.8, 1.18), 'trim', u=12, v=7, scale=(0.95, 1.05, 1.95))
    body.sphere(0.35, (x, 0.78, -1.13), 'trim', u=12, v=7, scale=(0.95, 1.0, 1.75))
    # Running board between them + chrome door handle.
    body.box((0.2, 0.07, 1.25), (x * 1.1, 0.44, 0.02), 'trim', bevel=0.03)
    body.box((0.04, 0.04, 0.16), (x * 1.075, 1.18, -0.2), 'chrome')
# Dark lower skirt (two-tone: maroon roof, wings and skirt; butter body).
body.box((1.66, 0.14, 3.3), (0, 0.5, 0.02), 'trim', bevel=0.05)
# Tall upright cabin with a darker belt line.
body.box((1.5, 0.84, 1.85), (0, 1.38, -0.45), 'butter', bevel=0.22, segs=3, taper=0.92)
body.box((1.53, 0.07, 1.88), (0, 1.0, -0.45), 'trim')
# Glass: windscreen (upright), side windows split by a pillar, small rear window.
body.box((1.24, 0.42, 0.06), (0, 1.5, 0.5), 'glass', rot_x=-0.08)
for z in (0.05, -0.8):
    body.box((1.53, 0.36, 0.62), (0, 1.5, z), 'glass')
body.box((1.0, 0.3, 0.06), (0, 1.52, -1.4), 'glass')
# Roof with a slight overhang (trim colour frames the cosy look).
body.box((1.3, 0.1, 1.7), (0, 1.8, -0.45), 'trim', bevel=0.05, segs=2)
body.box((1.44, 0.05, 1.8), (0, 1.73, -0.45), 'trim', bevel=0.02)
# Chrome grille with vertical slats, bumpers, mirrors, lamp bezels.
body.box((0.56, 0.46, 0.1), (0, 0.9, 1.83), 'chrome', bevel=0.04, taper=0.9)
for i in range(5):
    body.box((0.04, 0.34, 0.03), (-0.18 + i * 0.09, 0.88, 1.885), 'trim')
body.box((1.64, 0.11, 0.14), (0, 0.44, 1.9), 'chrome', bevel=0.05, segs=2)
body.box((1.6, 0.11, 0.14), (0, 0.44, -1.8), 'chrome', bevel=0.05, segs=2)
for x in (0.58, -0.58):
    # Big round lamp pods sitting on the front wings (lens bulges up, so it reads from above).
    body.cyl(0.22, 0.2, (x * 1.07, 1.22, 1.5), 'chrome', segs=12, axis='Z')
    body.cyl(0.03, 0.22, (x * 1.32, 1.2, 0.7), 'chrome', segs=5)
    body.cyl(0.07, 0.04, (x * 1.32, 1.32, 0.7), 'chrome', segs=8, axis='Z')
body.build('Taxi_Body', collection=coll)

lights = lp.Part()
for x in (0.58, -0.58):
    lights.sphere(0.19, (x * 1.07, 1.22, 1.6), 'headlight', u=12, v=7, scale=(1, 1, 0.8))
    lights.cyl(0.08, 0.06, (x * 1.25, 0.86, -1.74), 'taillight', segs=8, axis='Z')
lights.build('Taxi_Lights', collection=coll)

sign = lp.Part()
SIGN_TOP = 2.09
sign.box((0.86, 0.24, 0.4), (0, 1.97, 0.05), 'white', bevel=0.07, segs=2)
# 'TAXI' lettering lying on the lamp's top face, readable from the top-down camera.
cu = bpy.data.curves.new('TaxiText', 'FONT')
cu.body = 'TAXI'
cu.align_x = 'CENTER'
cu.align_y = 'CENTER'
cu.size = 0.27
cu.extrude = 0.012
cu.resolution_u = 1
tobj = bpy.data.objects.new('TaxiText', cu)
bpy.context.scene.collection.objects.link(tobj)
tme = bpy.data.meshes.new_from_object(tobj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(tobj, do_unlink=True)
bpy.data.curves.remove(cu)
# text x -> three -X (screen right), text y -> three +Z (screen up), text front -> three +Y.
lie = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
sign.mesh(tme, Matrix.Translation((0, SIGN_TOP + 0.008, 0.05)) @ lie, 'trim')
bpy.data.meshes.remove(tme)
sign.build('Taxi_Sign', pivot=(0, 1.97, 0.05), collection=coll)

spoiler = lp.Part()
spoiler.box((1.6, 0.07, 0.36), (0, 1.22, -1.62), 'trim', bevel=0.03)
for x in (0.55, -0.55):
    spoiler.box((0.07, 0.26, 0.1), (x, 1.08, -1.62), 'chrome')
spoiler.box((0.08, 0.18, 0.4), (0.8, 1.28, -1.62), 'coral')
spoiler.box((0.08, 0.18, 0.4), (-0.8, 1.28, -1.62), 'coral')
spoiler.build('Taxi_Spoiler', pivot=(0, 0.95, -1.62), collection=coll)

scoop = lp.Part()
scoop.box((0.5, 0.14, 0.46), (0, 1.17, 1.05), 'trim', taper=0.8, bevel=0.03)
scoop.box((0.36, 0.05, 0.04), (0, 1.17, 1.28), 'tire')
scoop.build('Taxi_Scoop', pivot=(0, 1.17, 1.05), collection=coll)

R = 0.38
for name, x, z in (('FL', 0.92, 1.2), ('FR', -0.92, 1.2), ('RL', 0.92, -1.15), ('RR', -0.92, -1.15)):
    tire = lp.Part()
    tire.cyl(R, 0.3, (x, R, z), 'tire', segs=12, axis='X', bevel=0.05)
    w = tire.build(f'Taxi_Wheel_{name}', pivot=(x, R, z), collection=coll)
    hub = lp.Part()
    hub.cyl(0.22, 0.315, (x, R, z), 'cream', segs=10, axis='X')
    hub.cyl(0.08, 0.33, (x, R, z), 'chrome', segs=6, axis='X')
    hub.build(f'Taxi_Hub_{name}', pivot=(x, R, z), collection=coll, parent=w)

print('taxi tris', lp.tri_count(coll.all_objects))
lp.export(coll, 'taxi.glb')
