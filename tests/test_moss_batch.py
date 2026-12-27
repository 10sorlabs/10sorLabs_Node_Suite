"""Run with python tests/test_moss_batch.py. No model downloads needed."""
import runpy
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch


class Pixels:
    device, dtype, shape = "cpu", "float32", (1, 32, 32, 3)

    def data_ptr(self):
        return id(self)

    def stride(self):
        return (3072, 96, 3, 1)


class TestMoss(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.encoded = []

        def native(clip, prompt, edit_format, images, vae):
            self.assertEqual(edit_format, "Moss-Image-Edit")
            self.calls.append(prompt)
            return ([vae.encode(images[k]) for k in sorted(images)],)

        modules = {
            "comfy_api.latest": NS(io=NS(ComfyNode=object, NodeOutput=lambda *a: a)),
            "comfy_extras.nodes_moss_image": NS(TextEncodeMOSSImageEdit=NS(execute=native)),
            "comfy.model_management": NS(throw_exception_if_processing_interrupted=lambda: None),
            "comfy.utils": NS(common_upscale=None),
        }
        ctx = patch.dict(sys.modules, modules)
        ctx.start()
        self.addCleanup(ctx.stop)
        path = Path(__file__).resolve().parents[1] / "moss_batch.py"
        self.node = runpy.run_path(str(path))["MossBatch"]
        self.args = dict(clip=[object()], vae=[NS(encode=self.encoded.append)],
                         image_1=[Pixels()], image_2=[Pixels()], negative_prompt=["negative"])

    def test_list_and_rerun(self):
        prompts = [f"<image1> <image2> shot {i}" for i in range(24)]
        pos, neg, timing = self.node.execute(prompt=prompts, **self.args)
        self.assertEqual(len(pos), 24)
        self.assertEqual(self.calls, ["negative"] + [f"Picture 1 Picture 2 shot {i}" for i in range(24)])
        self.assertEqual(len(self.encoded), 2)
        self.assertIn("2 VAE encodes", timing)
        self.node.execute(prompt=[prompts[7]], **self.args)
        self.assertEqual(self.calls[25:], ["negative", "Picture 1 Picture 2 shot 7"])
        self.assertEqual(len(self.encoded), 4)

    def test_invalid_inputs(self):
        for prompt in ([], [" "], ["<image3>"]):
            with self.assertRaises(ValueError):
                self.node.execute(prompt=prompt, **self.args)
        with self.assertRaises(ValueError):
            self.node.execute(prompt="test", image_4=[Pixels()], **self.args)


if __name__ == "__main__":
    unittest.main()
