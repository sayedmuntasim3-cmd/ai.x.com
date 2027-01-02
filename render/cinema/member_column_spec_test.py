"""The fact gates of the bridge-member and slab-column sequences: the stored specs pass, anything else falls back."""
import copy, json, unittest
from pathlib import Path
from bridge_member_spec import validate as member
from slab_column_spec import validate as slab
from failure_delivery import select_renderer

HERE = Path(__file__).resolve().parent
SPECS = {n: json.loads((HERE / "failures" / f"{n}.json").read_text()) for n in ("bridge-gusset", "bridge-eyebar", "slab-column")}


class Gates(unittest.TestCase):
    def test_stored_specs_pick_their_renderer(self):
        self.assertEqual(select_renderer(SPECS["bridge-gusset"]), "bridge_member_failure.py")
        self.assertEqual(select_renderer(SPECS["bridge-eyebar"]), "bridge_member_failure.py")
        self.assertEqual(select_renderer(SPECS["slab-column"]), "slab_column_failure.py")

    def test_another_cause_missing_fact_or_source_is_refused(self):
        for name, check in (("bridge-gusset", member), ("bridge-eyebar", member), ("slab-column", slab)):
            for change in (lambda s: s.update(cause="fire"), lambda s: s.update(facts=[]), lambda s: s["dimensionSources"].clear(), lambda s: s["shots"].pop(), lambda s: s.update(schematic=False)):
                bad = copy.deepcopy(SPECS[name]); change(bad)
                with self.assertRaisesRegex(ValueError, "fallback"):
                    check(bad)


if __name__ == "__main__":
    unittest.main()
