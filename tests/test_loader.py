import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(sys.modules, {"folder_paths": Mock()}):
    import reference_loader as mod


class Tests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        mod.folder_paths.get_input_directory.return_value = tmp.name
        self.folder = Path(tmp.name) / "10sorLabs"
        self.folder.mkdir()
        self.node = mod.ReferenceLoader()

    def test_order_and_cache(self):
        items = [{"kind": k, "name": n} for k, n in zip(
            ["image", "video", "audio", "image"], ["a.png", "b.mp4", "c.wav", "d.jpg"])]
        for item in items:
            (self.folder / item["name"]).touch()
        raw = json.dumps(items)
        self.assertIs(self.node.VALIDATE_INPUTS(raw), True)
        with patch.object(mod, "decode", side_effect=lambda k, r, p: p.name):
            output = self.node.load(raw)
        self.assertEqual(output[:4], ("a.png", "b.mp4", "c.wav", "d.jpg"))
        self.assertEqual(len(output), len(self.node.RETURN_TYPES))
        before = self.node.IS_CHANGED(raw)
        (self.folder / "a.png").write_bytes(b"changed")
        self.assertNotEqual(before, self.node.IS_CHANGED(raw))

    def test_reject(self):
        (self.folder / "a.jpg").touch()
        for raw in ["[]", "bad", "null", "[1]", json.dumps([{"kind":"image","name":"a.jpg"}]*33)]:
            self.assertIsInstance(self.node.VALIDATE_INPUTS(raw), str)
        for name in ("../a.jpg", "x\\a.jpg", "missing.jpg", "a.mp4", "C:a.jpg"):
            raw = json.dumps([{"kind":"image", "name":name}])
            self.assertIsInstance(self.node.VALIDATE_INPUTS(raw), str)


if __name__ == "__main__":
    unittest.main()
