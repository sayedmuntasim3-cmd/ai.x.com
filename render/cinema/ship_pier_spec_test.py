"""Data, provenance, and mechanism tests for the two supported topologies."""
import copy,json,sys,unittest
from pathlib import Path
HERE=Path(__file__).parent
sys.path.insert(0,str(HERE.parent/"three-d"))
from ship_pier_spec import validate,BASE,VESSEL,EXTRA
from ship_pier_geometry import layout,ship_pose,state,span_motion
from failure_delivery import select_renderer
def load(k):return json.loads((HERE/"failures"/("ship-"+k+".json")).read_text())
KEY=load("key-bridge");SKY=load("skyway")
class ShipPierTests(unittest.TestCase):
    def test_valid_profiles(self):
        for s in (KEY,SKY):
            with self.subTest(s=s["id"]):
                self.assertIsNone(validate(s));self.assertEqual(select_renderer(s),"ship_pier_failure.py")
    def test_missing_sources_reject(self):
        for spec in (KEY,SKY):
            for k in spec["dimensionSources"]:
                s=copy.deepcopy(spec);del s["dimensionSources"][k]
                with self.assertRaisesRegex(ValueError,"dimension/source"):validate(s)
    def test_missing_facts_reject(self):
        for spec in (KEY,SKY):
            for f in spec["facts"]:
                s=copy.deepcopy(spec);s["facts"].remove(f)
                with self.assertRaisesRegex(ValueError,"evidence"):validate(s)
    def test_mismatched_hull_and_pier(self):
        for group,k,v in (("bridge","pier","two-column-anchor"),("ship","type","bulk-carrier")):
            s=copy.deepcopy(KEY);s[group][k]=v
            with self.assertRaisesRegex(ValueError,"evidence"):validate(s)
    def test_bad_dimension(self):
        s=copy.deepcopy(KEY);s["bridge"]["spanM"]=float("nan")
        with self.assertRaisesRegex(ValueError,"dimension"):validate(s)
    def test_dimension_changes_geometry(self):
        s=copy.deepcopy(KEY);s["bridge"]["spanM"]*=1.1
        self.assertNotEqual(layout(KEY)["channel"],layout(s)["channel"])
    def test_key_main_three_spans(self):
        a=layout(KEY);b=[x for x in a["spans"] if x[2]!="girder"]
        self.assertEqual(len(b),3)
        self.assertAlmostEqual(b[1][1]-b[1][0],365.76)
        self.assertEqual(len([p for p in a["piers"] if p[1]=="four-column-rigid-frame"]),2)
    def test_skyway_anchor_and_independent_side(self):
        a=layout(SKY);b=[x for x in a["spans"] if x[2]!="girder"]
        self.assertEqual([x[3] for x in b],[False,False,True,True,True,True])
        self.assertAlmostEqual(sum(x[1]-x[0] for x in b if x[3]),384.429,places=3)
        self.assertIn((0,"two-column-anchor"),a["piers"])
    def test_approach_then_continues(self):
        for s in (KEY,SKY):
            a=layout(s);x,y,yaw=ship_pose(s,0)
            self.assertLess(abs(x-a["channel"]),s["bridge"]["channelM"]/2+1)
            self.assertGreater(ship_pose(s,24)[1],ship_pose(s,12.9)[1]+10)
            yy=[ship_pose(s,i/8)[1] for i in range(264)]
            self.assertTrue(all(a<=b for a,b in zip(yy,yy[1:])))
    def test_order(self):
        for s in (KEY,SKY):
            self.assertEqual(state(s,10)["fracture"],0)
            self.assertGreater(state(s,18)["fracture"],0)
            self.assertEqual(state(s,18)["deck"],0)
            self.assertEqual(state(s,31)["deck"],1)
    def test_approaches_do_not_fall(self):
        for s in (KEY,SKY):
            for span in layout(s)["spans"]:
                if span[2]=="girder":self.assertEqual(span_motion(s,span,32),(0,0,0,0))
    def test_cantilever_dimension_consistency(self):
        s=copy.deepcopy(SKY);s["bridge"]["cantileverM"]+=3
        with self.assertRaisesRegex(ValueError,"cantilever"):validate(s)
    def test_schedule_reject(self):
        s=copy.deepcopy(KEY);s["shots"][2]["seconds"]=3
        with self.assertRaisesRegex(ValueError,"schedule"):validate(s)
if __name__=="__main__":unittest.main()
