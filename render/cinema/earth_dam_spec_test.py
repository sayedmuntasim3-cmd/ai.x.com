import copy
import json
from pathlib import Path
import unittest

from earth_dam_spec import validate

SPEC = json.loads((Path(__file__).parent/"failures/earth-dam.json").read_text())


class EvidenceTest(unittest.TestCase):
    def test_schematic_fixture(self):
        validate(SPEC)
        self.assertEqual(sum(s["seconds"] for s in SPEC["shots"]),33)
        self.assertTrue(all(s["say"] for s in SPEC["shots"]))

    def test_refuses_other_mechanisms_or_wrong_part(self):
        for field, value in (("cause","overtopping"),("kind","concrete dam"),("part","spillway")):
            with self.subTest(field=field):
                bad=copy.deepcopy(SPEC); bad[field]=value
                with self.assertRaisesRegex(ValueError,"fallback"):
                    validate(bad)

    def test_refuses_unsupported_progression(self):
        for i in range(3):
            bad=copy.deepcopy(SPEC); bad["facts"].pop(i)
            with self.assertRaisesRegex(ValueError,"fact record"):
                validate(bad)

    def test_no_dimensions_as_facts(self):
        for field, value in (("schematic",False),("dimensionSources",{"height":"unverified"})):
            bad=copy.deepcopy(SPEC); bad[field]=value
            with self.assertRaisesRegex(ValueError,"surveyed dimensions"):
                validate(bad)

    def test_wrong_order(self):
        bad=copy.deepcopy(SPEC); bad["shots"].reverse()
        with self.assertRaisesRegex(ValueError,"schedule"):
            validate(bad)


if __name__=="__main__":
    unittest.main()
