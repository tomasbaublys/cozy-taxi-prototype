"""
Cozy Taxi low-poly helpers, executed inside Blender through Blender MCP.

All geometry is authored in *three.js space* (Y up, +Z = forward / "north",
front facades face -Z toward the game camera) and converted to Blender space
(Z up) on creation, so the GLB exported with export_yup=True lands in the game
with exactly the coordinates written here.

Colours come from ONE palette texture (8x8 cells): every face's UVs point at
the centre of its palette cell, and every mesh shares the single "Palette"
material. Face colour is carried in face.material_index while building and
converted to UVs in finish().
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, 'art')
MODELS = os.path.join(ROOT, 'public', 'models')

# three (x, y, z) -> blender (x, -z, y)
T2B = Matrix.Rotation(math.radians(90), 4, 'X')

GRID = 8
CELL_PX = 8
# Shared warm palette. Index = cell (row-major, top-left first).
PALETTE = {
    'yellow': 'ffc531', 'cream': 'fff1cf', 'plum': '3b3340', 'tire': '2a2430',
    'glass': '4d6478', 'headlight': 'fff6d8', 'taillight': 'ff5a4e', 'skin': 'f2c6a0',
    'skin2': 'd9a073', 'teal': '4f9d8f', 'coral': 'e8604c', 'purple': '8e6fd8',
    'hair': '4a3630', 'mustard': 'f2c14e', 'peach': 'e9a07a', 'mint': '9cc9b4',
    'sand': 'f2c57c', 'lavender': 'b9a6d9', 'rose': 'e58b8b', 'sky': '8fb8d8',
    'terracotta': 'c8664f', 'slate': '7a5c6e', 'wall': 'fbefe0', 'leaf': '7cc254',
    'leaf2': '4c9a4a', 'trunk': '8a5a3c', 'window': 'ffe3a3', 'stone': 'cdbba5',
    'wood': 'b07a4f', 'curb': 'a98f78', 'metal': '8f8a93', 'awning': 'e0574a',
    'blue': '5a8fd8', 'green': '6fbf73', 'orange': 'f39a4a', 'pine': '3d8650',
    'blonde': 'f0cf7a', 'pink': 'f4a8b8', 'white': 'ffffff', 'darkglass': '33404f',
    'lawn': '8ccc5c', 'soil': '7a5236', 'cabbage': '9cd65c', 'carrot': 'f08a3a', 'beak': 'f5b041',
    'mallard': '3f8f6a', 'reed': '86a95a', 'rock': 'b5ada3', 'plank': 'c99a66', 'berry': 'd94f6b',
    'lime': 'a6d755', 'feather': 'fff8ec',
    'butter': 'f6cc62', 'trim': '6a3d3a', 'chrome': 'e3e6ea',
    # M5 polish (landmarks, backdrop, pigs): fills the 8x8 grid exactly.
    'snow': 'f7f4ef', 'hill': '8fbf5a', 'hill2': '6fa14e', 'rockgrey': '9d958f',
    'pigpink': 'f2a7a0', 'snout': 'e07f86', 'barn': 'b9473c', 'post': 'd8433a', 'navy': '35507a',
}
assert len(PALETTE) <= GRID * GRID, 'palette full: grow GRID and rebuild every GLB'
NAMES = list(PALETTE.keys())


def idx(colour):
    return NAMES.index(colour)


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def paint_palette(img):
    """(Re)write every palette cell; runs each build so new colours never come out black."""
    size = GRID * CELL_PX
    px = [0.0] * (size * size * 4)
    for i, name in enumerate(NAMES):
        r, g, b = hex_rgb(PALETTE[name])
        c, row = i % GRID, i // GRID
        for y in range(CELL_PX):
            for x in range(CELL_PX):
                py = size - 1 - (row * CELL_PX + y)  # image origin is bottom-left
                o = (py * size + c * CELL_PX + x) * 4
                px[o:o + 4] = [r, g, b, 1.0]
    img.pixels = px
    img.filepath_raw = os.path.join(ART, 'palette.png')
    img.file_format = 'PNG'
    img.save()
    img.pack()


_painted = False


def palette_material():
    """Shared material. The palette image is recreated once per script run: repainting a packed
    image in place leaves the old bytes in the export, so new colours would come out black."""
    global _painted
    mat = bpy.data.materials.get('Palette')
    if not _painted:
        size = GRID * CELL_PX
        fresh = bpy.data.images.new('palette_fresh', size, size, alpha=False)
        paint_palette(fresh)
        old = bpy.data.images.get('palette')
        if old:
            old.user_remap(fresh)
            bpy.data.images.remove(old)
        fresh.name = 'palette'
        _painted = True
    img = bpy.data.images['palette']
    if mat:
        return mat

    mat = bpy.data.materials.new('Palette')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.8
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Closest'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def cell_uv(i):
    c, row = i % GRID, i // GRID
    return ((c + 0.5) / GRID, 1 - (row + 0.5) / GRID)


class Part:
    """Accumulates primitives into one bmesh (in three space)."""

    def __init__(self):
        self.bm = bmesh.new()

    def _tag(self, geom_faces, colour):
        for f in geom_faces:
            f.material_index = idx(colour)

    @staticmethod
    def _faces_of(verts):
        """Faces built from a primitive's fresh verts (BMesh reuses freed slots, so indices lie)."""
        return list({f for v in verts for f in v.link_faces})

    def box(self, size, pos, colour, bevel=0.0, segs=1, taper=1.0, taper_z=None, rot_y=0.0, rot_x=0.0, rot_z=0.0):
        """Axis box w,h,d centred at pos. taper scales the top face (x and z, or z via taper_z)."""
        w, h, d = size
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res['verts']
        for v in verts:
            top = v.co.z > 0  # create_cube is Z-up; we treat its Z as three Y
            x, y, z = v.co.x * w, v.co.z * h, -v.co.y * d
            if top:
                x *= taper
                z *= taper if taper_z is None else taper_z
            v.co = Vector((x, y, z))
        rot = Matrix.Rotation(rot_y, 4, 'Y') @ Matrix.Rotation(rot_x, 4, 'X') @ Matrix.Rotation(rot_z, 4, 'Z')
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(pos)) @ rot, verts=verts)
        faces = self._faces_of(verts)
        self._tag(faces, colour)
        if bevel > 0:
            edges = list({e for f in faces for e in f.edges})
            res = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segs, affect='EDGES',
                                  profile=0.5, clamp_overlap=True)
            self._tag(res['faces'], colour)
        return self

    def cyl(self, r, h, pos, colour, segs=8, r2=None, axis='Y', bevel=0.0, rot_y=0.0):
        """Cylinder / cone (r2) along axis, centred at pos."""
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs,
                                    radius1=r, radius2=r if r2 is None else r2, depth=h)
        verts = res['verts']
        # create_cone is along Z; map to three axis
        to_y = Matrix.Rotation(math.radians(-90), 4, 'X')  # z -> y
        if axis == 'X':
            m = Matrix.Rotation(math.radians(-90), 4, 'Z') @ to_y
        elif axis == 'Z':
            m = Matrix.Rotation(math.radians(90), 4, 'X') @ to_y
        else:
            m = to_y
        m = Matrix.Translation(Vector(pos)) @ Matrix.Rotation(rot_y, 4, 'Y') @ m
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        faces = self._faces_of(verts)
        self._tag(faces, colour)
        if bevel > 0:
            cap_edges = [e for f in faces if len(f.verts) > 4 for e in f.edges]
            res = bmesh.ops.bevel(self.bm, geom=list(set(cap_edges)), offset=bevel, segments=1,
                                  affect='EDGES', profile=0.5, clamp_overlap=True)
            self._tag(res['faces'], colour)
        return self

    def ico(self, r, pos, colour, subdiv=1, scale=(1, 1, 1)):
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, radius=r)
        m = Matrix.Translation(Vector(pos)) @ Matrix.Diagonal((*scale, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=res['verts'])
        self._tag(self._faces_of(res['verts']), colour)
        return self

    def sphere(self, r, pos, colour, u=8, v=5, scale=(1, 1, 1)):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=u, v_segments=v, radius=r)
        m = Matrix.Translation(Vector(pos)) @ Matrix.Diagonal((*scale, 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=res['verts'])
        self._tag(self._faces_of(res['verts']), colour)
        return self

    def prism(self, w, h, d, pos, colour, overhang=0.0):
        """Gable roof: triangle profile in X/Y, extruded along Z."""
        hw, hd = w / 2 + overhang, d / 2 + overhang
        x, y, z = pos
        pts = [(-hw, 0, -hd), (hw, 0, -hd), (0, h, -hd), (-hw, 0, hd), (hw, 0, hd), (0, h, hd)]
        vs = [self.bm.verts.new((x + a, y + b, z + c)) for a, b, c in pts]
        for f in ((0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)):
            self.bm.faces.new([vs[i] for i in f])
        self._tag(self._faces_of(vs), colour)
        return self

    def mesh(self, me, matrix, colour):
        """Append an existing mesh (e.g. converted text) transformed into three space."""
        tb = bmesh.new()
        tb.from_mesh(me)
        bmesh.ops.transform(tb, matrix=matrix, verts=tb.verts)
        for f in tb.faces:
            f.material_index = idx(colour)
        tmp = bpy.data.meshes.new('tmp')
        tb.to_mesh(tmp)
        tb.free()
        self.bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
        return self

    def merge(self, other_bm_part):
        """Append another Part's geometry."""
        me = bpy.data.meshes.new('tmp')
        other_bm_part.bm.to_mesh(me)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        return self

    def build(self, name, pivot=(0, 0, 0), collection=None, parent=None):
        """Create the Blender object; geometry stays where it was authored, origin moves to pivot."""
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.translate(bm, vec=-Vector(pivot), verts=bm.verts)
        bmesh.ops.transform(bm, matrix=T2B, verts=bm.verts)
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            u, v = cell_uv(f.material_index)
            for loop in f.loops:
                loop[uv].uv = (u, v)
            f.material_index = 0
            f.smooth = False
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(palette_material())
        obj = bpy.data.objects.new(name, me)
        coll = collection or bpy.context.scene.collection
        coll.objects.link(obj)
        world_pivot = T2B @ Vector(pivot)
        if parent is not None:
            obj.parent = parent
            obj.location = world_pivot - parent.location  # parents are never rotated/scaled
        else:
            obj.location = world_pivot
        return obj


def collection(name):
    coll = bpy.data.collections.get(name)
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for me in list(bpy.data.meshes):
            if me.users == 0:
                bpy.data.meshes.remove(me)
    else:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def tri_count(objs):
    total = 0
    for o in objs:
        if o.type == 'MESH':
            total += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return total


def export(coll, filename):
    os.makedirs(MODELS, exist_ok=True)
    coll.hide_viewport = False
    bpy.ops.object.select_all(action='DESELECT')
    for o in coll.all_objects:
        o.hide_set(False)
        o.select_set(True)
    path = os.path.join(MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=True, export_texcoords=True, export_normals=True, export_materials='EXPORT',
    )
    print('exported', path, os.path.getsize(path), 'bytes,', tri_count(coll.all_objects), 'tris')
