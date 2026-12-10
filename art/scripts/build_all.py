"""Rebuild every asset and save the Blender source. Run inside Blender (via Blender MCP):
    import runpy; runpy.run_path('<repo>/art/scripts/build_all.py')
"""
import os
import runpy
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
for script in ('build_taxi.py', 'build_characters.py', 'build_buildings.py', 'build_props.py', 'build_nature.py', 'build_landmarks.py'):
    sys.modules.pop('lowpoly', None)
    runpy.run_path(os.path.join(HERE, script))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(HERE), 'cozy_taxi.blend'), compress=True)
print('saved blend')
