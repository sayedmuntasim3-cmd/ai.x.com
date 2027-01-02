"""Standalone spec validation and explicit renderer dispatch."""
import copy
import json
from pathlib import Path
import unittest
from hanging_walkway_spec import validate, FACTS
from failure_delivery import select_renderer

HERE=Path(__file__).resolve().parent
SPEC=json.loads((HERE/"failures/hanging-walkway.json").read_text())

class WalkwaySpecTests(unittest.TestCase):
    def test_valid(self):
        self.assertIsNone(validate(SPEC))
        self.assertEqual(select_renderer(SPEC),"walkway_failure.py")
    def test_dam_dispatch_unchanged(self):
        self.assertEqual(select_renderer(json.loads((HERE/"failures/earth-dam.json").read_text())),"earth_dam_failure.py")
    def test_missing_facts(self):
        for fact in FACTS:
            spec=copy.deepcopy(SPEC);spec["facts"].remove(fact)
            with self.assertRaisesRegex(ValueError,"evidence incomplete"):
                validate(spec)
    def test_missing_dimensions(self):
        for key in SPEC["dimensionSources"]:
            spec=copy.deepcopy(SPEC);spec["dimensionSources"].pop(key)
            with self.assertRaisesRegex(ValueError,"source-backed"):
                validate(spec)
    def test_unsupported_dispatch(self):
        with self.assertRaisesRegex(ValueError,"unsupported"):
            select_renderer({"kind":"other"})
    def test_wrong_mechanism(self):
        spec=copy.deepcopy(SPEC);spec["cause"]="rod fracture"
        with self.assertRaisesRegex(ValueError,"supported"):
            validate(spec)
    def test_wrong_schedule(self):
        spec=copy.deepcopy(SPEC);spec["shots"][1]["seconds"]=6
        with self.assertRaisesRegex(ValueError,"schedule"):
            validate(spec)
    def test_must_be_schematic(self):
        spec=copy.deepcopy(SPEC);spec["schematic"]=False
        with self.assertRaisesRegex(ValueError,"schematic"):
            validate(spec)

if __name__=="__main__":unittest.main()
