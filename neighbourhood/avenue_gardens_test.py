import unittest


class GardenSurvey(unittest.TestCase):
    def test_raw_inventory_includes_every_eligible_camera_and_splits_checks(self):
        from neighbourhood.avenue_gardens import sites
        from neighbourhood.avenue_views import OUT,read
        inventory=read(OUT/"inventory.json")
        study=sites()
        self.assertEqual(study.keys(),inventory.keys())
        for key,site in study.items():
            self.assertEqual(set(site["cameras"]),set(inventory[key]["review"]+[inventory[key]["check"]]))
            self.assertEqual(site["check"],inventory[key]["check"])
            self.assertNotIn("garden",site)
            self.assertNotIn("paths",site)
        self.assertEqual(len(study["7469"]["cameras"]),29)
        self.assertTrue(4 < study["7469"]["depth"] < 5)

    def test_pilot_is_independent_of_examples_and_manual_layout(self):
        from neighbourhood.avenue_gardens import detect,read,CACHE,examples
        row=read(CACHE/"sites.json")["7469"]
        result=detect("7469",row)
        self.assertEqual(set(result["views"]),set(row["cameras"]))
        self.assertNotIn(row["check"],result["sources"])
        self.assertNotIn("7469",examples())
        self.assertTrue(result["beds"])
        self.assertTrue(result["fences"])
        self.assertFalse(result["gates"])
        self.assertEqual(result,detect("7469",dict(row,garden={},paths=[123])))
        for run in result["beds"]+result["fences"]:
            self.assertGreaterEqual(len(run["support"]),2)
            self.assertTrue(0<=run["start"]<run["end"]<=1)

    def test_panel_and_iron_gate_have_separate_evidence(self):
        from neighbourhood.avenue_gardens import detect,read,CACHE
        study=read(CACHE/"sites.json")
        for k,kind,centre in [("7364","panel",.08),("7443","iron",.55)]:
            result=detect(k,study[k])
            self.assertTrue(any(v["kind"]==kind and abs((v["start"]+v["end"])/2-centre)<.12 and len(v["support"])>=2 for v in result["gates"]),k)
        for k in ("7375","7316"):
            result=detect(k,study[k])
            self.assertFalse(result["gates"])
            self.assertFalse(result["fences"])

    def test_comparison_scores_predictions_only_after_they_are_frozen(self):
        from neighbourhood.avenue_gardens import benchmark,CACHE,read
        result=benchmark("7469",read(CACHE/"7469.json"),CACHE/"before.bin")
        self.assertEqual(result["beds"]["observed"],2)
        self.assertEqual(result["fences"]["observed"],2)
        self.assertTrue(0<result["beds"]["iou"]<=1)
        self.assertTrue(0<result["fences"]["iou"]<1)
