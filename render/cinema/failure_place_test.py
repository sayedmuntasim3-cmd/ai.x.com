"""Standalone Blender geometry checks for the revised illustrative valley.
Run: blender -b --factory-startup --python render/cinema/failure_place_test.py
"""
import sys
from pathlib import Path
import unittest
import numpy as np
import bpy

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
sys.path.insert(0,str(HERE.parent/"three-d"))
from earth_dam_failure import reservoir, flood, bed, crest_road
from earth_dam_geometry import section
from failure_place import valley_height, river_center, dust_cloud
from build_scene import material


class LandscapeTest(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.mat=material("test","#786650")

    def test_valley_abutments_rise_above_crest(self):
        self.assertGreater(float(valley_height(0,-22)),8.0)
        self.assertGreater(float(valley_height(0,22)),8.0)
        self.assertLess(float(valley_height(16,river_center(16))),.5)

    def test_breach_progresses_and_road_does_not_bridge(self):
        self.assertGreater(float(section(20,0,0)[0]),7.9)
        self.assertLess(float(section(30,0,0)[0]),1.0)
        road=crest_road(30,False,self.mat)
        for face in road.data.polygons:
            self.assertTrue(all(abs(road.data.vertices[i].co.y)>1 for i in face.vertices))

    def test_connected_reservoir_and_flood(self):
        for t in (26.25,30.25):
            with self.subTest(t=t):
                level,shore,obs=reservoir(t,False,self.mat)
                flood_obs=flood(t,level,shore,self.mat,self.mat,self.mat)
                lake=obs[0]; torrent=flood_obs[0]
                lv=np.array([v.co[:] for v in lake.data.vertices])
                used=sorted({i for poly in torrent.data.polygons for i in poly.vertices})
                fv=np.array([torrent.data.vertices[i].co[:] for i in used])
                # At the opening centerline the lake reaches the tongue; the
                # two modules overlap in X at matching free-surface height.
                lake_center=lv[np.abs(lv[:,1])<.8]
                flood_center=fv[np.abs(fv[:,1])<.8]
                lip=lake_center[:,0].max()
                candidates=flood_center[(flood_center[:,0]>lip-.6)&(flood_center[:,0]<lip+.2)]
                self.assertGreater(len(candidates),0)
                self.assertLess(float(np.min(np.abs(candidates[:,2]-level))),.26)
                self.assertGreater(float(fv[:,0].max()),150.)
                # Downstream flood follows the curving floor, not a floating sheet.
                p=fv[(fv[:,0]>30)&(fv[:,0]<55)]
                self.assertTrue(np.all(p[:,2]>=bed(t,p[:,0],p[:,1])-.001))

    def test_reusable_dry_grit_is_time_bounded(self):
        at=[(1.,(0.,0.,2.),.5)]
        self.assertIsNone(dust_cloud(.5,at,self.mat))
        ob=dust_cloud(1.8,at,self.mat)
        self.assertIsNotNone(ob)
        self.assertGreater(len(ob.data.vertices),0)
        self.assertIsNone(dust_cloud(4.,at,self.mat))


if __name__=="__main__":
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(LandscapeTest)
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():sys.exit(1)
