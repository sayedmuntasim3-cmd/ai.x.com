"""Run the 3D scene builder with Blender as a Python module (`pip install bpy`), no display needed.

    python render/three-d/bpy_launcher.py render/three-d/build_scene.py -- --spec s.json --out frames/

The official Blender binary runs the builder directly (`blender -b --python build_scene.py -- ...`); this
launcher only exists so a machine without a Blender install renders the same clip, in the same command shape.
"""
import runpy
import sys

SCRIPT = sys.argv[1]
sys.argv = ["blender", "--"] + sys.argv[2:]
runpy.run_path(SCRIPT, run_name="__main__")
