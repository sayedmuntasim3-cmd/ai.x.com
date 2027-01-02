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
from failure_water import front_x, rounded_batch, surface_geometry
from earth_dam_failure import stream_center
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
                self.assertAlmostEqual(float(fv[:,0].max()),front_x(t),places=3)
                self.assertIsNotNone(torrent.data.attributes.get("advect"))
                self.assertIsNotNone(torrent.data.attributes.get("aeration"))
                self.assertFalse(any("streaks" in o.name for o in flood_obs[1:]))
                # Downstream flood follows the curving floor, not a floating sheet.
                p=fv[(fv[:,0]>30)&(fv[:,0]<55)]
                # The water margin intentionally intersects ground a few cm in
                # normalized drawing units; it must not hover or expose a wall.
                self.assertTrue(np.all(p[:,2]>=bed(t,p[:,0],p[:,1])-.10))
                self.assertGreater(float(front_x(30.25)),float(front_x(26.25))+15)
                X,Y,H,aer,mud,opacity=surface_geometry(t,level,shore,stream_center,bed)
                self.assertEqual(len(torrent.data.polygons),(X.shape[0]-1)*(X.shape[1]-1))
                self.assertLess(float(X.min()),-250.)
                self.assertLess(float(opacity[0,-10]),.20)
                self.assertGreater(float(opacity[X.shape[0]//2,-35]),.90)
                k=int(np.argmin(abs(X[0])))
                for j in (0,-1):
                    self.assertLess(abs(float(H[j,k]-bed(t,X[j,k],Y[j,k]))),.65)

    def test_opening_stream_stays_attached_to_bed(self):
        t=24.5
        level,shore,_=reservoir(t,False,self.mat)
        X,Y,H,*_=surface_geometry(t,level,shore,stream_center,bed)
        m=X.shape[0]//2; where=(X[m]>-.8)&(X[m]<16.5)
        self.assertTrue(np.all(H[m,where]>=bed(t,X[m,where],Y[m,where])-.075))
    
    def test_rounded_stones_have_curved_smooth_faces(self):
        ob=rounded_batch("stones",[(0,0,0),(1,1,1)],[(.14,.19,.24),(.26,.15,.17)],self.mat,321)
        self.assertGreater(len(ob.data.vertices),40)
        self.assertTrue(all(f.use_smooth for f in ob.data.polygons))
        self.assertTrue(any(len(f.vertices)==4 for f in ob.data.polygons))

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
