"""Run via blender -b --python render/three-d/walkway_geometry_test.py."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
from build_scene import reset_scene,material
from walkway_geometry import (state,Z2,Z4,OFFSET,BHEIGHT,ROD_RADIUS,ROD_Y,
                              box_beam,connection,washer_nut)

class GeometryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reset_scene(dict(samples=1,width=32,height=32,fps=8))
        cls.m=material("steel","#91999F",metallic=.7)
    def test_dimensions(self):
        self.assertAlmostEqual(BHEIGHT,.2032)
        self.assertAlmostEqual(OFFSET,.1016)
        self.assertAlmostEqual(2*ROD_RADIUS,.03175)
    def test_staged_deformation(self):
        self.assertEqual(state(0)["upper_drop"],0)
        self.assertGreater(state(21)["lower_open"],0)
        self.assertEqual(state(21)["upper_open"],0)
        self.assertEqual(state(27.2)["upper_open"],1)
        self.assertEqual(state(27.2)["lower_drop"],0)
        self.assertAlmostEqual(Z4-state(29.3)["upper_drop"]-(Z2-state(29.3)["lower_drop"]),.48)
    def test_no_rebound(self):
        samples=[state(i/8) for i in range(264)]
        for k in ("upper_drop","lower_drop"):
            self.assertTrue(all(a[k]<=b[k]+1e-9 for a,b in zip(samples,samples[1:])))
    def test_open_channels(self):
        obs=box_beam(0,0,Z4,self.m,self.m)
        self.assertEqual(sum(o.name.startswith("channel vertical web") for o in obs),2)
        self.assertEqual(sum(o.name.startswith("upper channel flange") for o in obs),2)
        self.assertEqual(sum(o.name.startswith("lower channel flange") for o in obs),2)
        self.assertTrue(any(o.name.startswith("toe weld seam") for o in obs))
    def test_fixed_roof_hanger_bearing(self):
        before=connection(0,0,Z4,0,self.m,self.m,self.m)
        after=connection(0,0,Z4,27.2,self.m,self.m,self.m)
        def positions(obs):
            return sorted(tuple(o.location) for o in obs if o.name.startswith("hexagonal threaded nut"))
        b=positions(before);a=positions(after)
        for i in (0,3):
            self.assertAlmostEqual(a[i][2],b[i][2],places=5)
        for i in (1,2):
            self.assertAlmostEqual(b[i][2]-a[i][2],.34,places=5)
        self.assertAlmostEqual(abs(b[0][1]-b[1][1]),OFFSET,places=5)
    def test_lower_hanger_bearing_stays_near_original(self):
        obs=box_beam(0,0,Z4,self.m,self.m,lower_open=1,upper_open=1)
        # Forensic deformation is centered on the roof hanger, not the
        # adjacent lower hanger. The latter is not depicted as a second rupture.
        flange=next(o for o in obs if o.name.startswith("upper channel flange"))
        def gap_at(y):
            pts=sorted(flange.data.vertices,key=lambda v:abs(v.co.y-y))[:8]
            return min(abs(v.co.x) for v in pts)
        self.assertGreater(gap_at(-ROD_Y),gap_at(-ROD_Y+OFFSET)*2)
    def test_hollow_nut(self):
        obs=washer_nut(0,0,Z4,self.m,self.m)
        for ob in obs:
            self.assertGreater(min((v.co.x**2+v.co.y**2)**.5 for v in ob.data.vertices),ROD_RADIUS)

if __name__=="__main__":
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(GeometryTests))
    if not result.wasSuccessful():sys.exit(1)
