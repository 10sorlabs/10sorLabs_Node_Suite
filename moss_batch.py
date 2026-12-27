"""MOSS-Image Edit conditioning for 10sorLabs prompt lists."""
import logging
import math
import re
from time import perf_counter

from comfy_api.latest import io

LOG = logging.getLogger(__name__)


def _one(value, label):
    if isinstance(value, (tuple, list)):
        if len(value) != 1:
            raise ValueError(f"{label} must be shared across all prompts.")
        return value[0]
    return value


class _RunVAE:
    """Reuse the native encoder's RGB views for this execution only."""

    def __init__(self, vae):
        self.vae = vae
        self.cache = {}

    def encode(self, pixels):
        key = (pixels.device, pixels.dtype, pixels.data_ptr(), pixels.shape, pixels.stride())
        if key not in self.cache:
            # Keep the view alive so its address cannot be recycled during this run.
            self.cache[key] = (pixels, self.vae.encode(pixels))
        return self.cache[key][1]


class MossBatch(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="TenSorLabsMossBatch",
            display_name="10sorLabs MOSS Image Prompt Encoder",
            category="10sorLabs",
            description="For the Moss-Image-Edit LoRA. One shared set of 1–4 references. "
                        "Use Empty Flux2 Latent Image with batch_size 1.",
            is_input_list=True,
            inputs=[
                io.Clip.Input("clip"),
                io.String.Input("prompt", force_input=True),
                io.Vae.Input("vae"),
                io.Image.Input("image_1"),
                *[io.Image.Input(f"image_{i}", optional=True) for i in range(2, 5)],
                io.String.Input("negative_prompt", multiline=True,
                                default="nsfw, worst quality, bad anatomy, watermark, jpeg artifact"),
                io.Int.Input("resolution", default=1024, min=0, max=4096, step=32,
                             tooltip="Per-reference pixel budget: resolution squared. "
                                     "Never enlarges small inputs. Zero disables scaling. "
                                     "Dimensions are rounded to multiples of 16."),
            ],
            outputs=[
                io.Conditioning.Output(display_name="positive", is_output_list=True),
                io.Conditioning.Output(display_name="negative"),
                io.String.Output(display_name="timing"),
            ],
        )

    @classmethod
    def execute(cls, clip, prompt, vae, image_1, negative_prompt="", resolution=1024,
                image_2=None, image_3=None, image_4=None):
        try:
            from comfy_extras.nodes_moss_image import TextEncodeMOSSImageEdit
        except ImportError as exc:
            raise RuntimeError("Update ComfyUI to a build with Text Encode MOSS-Image Edit.") from exc
        from comfy.model_management import throw_exception_if_processing_interrupted
        from comfy.utils import common_upscale

        start = perf_counter()
        texts = [prompt] if isinstance(prompt, str) else list(prompt)
        if not texts or any(not isinstance(t, str) or not t.strip() for t in texts):
            raise ValueError("Connect a non-empty prompt or Dataset Review prompt list.")
        model = _one(clip, "clip")
        encoder = _RunVAE(_one(vae, "vae"))
        size = _one(resolution, "resolution")
        refs = {}
        for i, value in enumerate((image_1, image_2, image_3, image_4), 1):
            if value is None or (isinstance(value, (list, tuple)) and not value):
                continue
            image = _one(value, f"image_{i}")
            if image is None:
                continue
            if len(refs) != i - 1:
                raise ValueError("Connect references in order starting at image_1, without gaps.")
            if len(image.shape) != 4 or image.shape[0] != 1 or image.shape[-1] < 3:
                raise ValueError(f"image_{i}: use one RGB or RGBA still per socket.")
            h, w = image.shape[1:3]
            if min(h, w) < 16:
                raise ValueError("References must be at least 16 pixels on each side.")
            scale = min(1., size / math.sqrt(h * w)) if size else 1.
            width, height = (max(16, int(d * scale / 16) * 16) for d in (w, h))
            if (width, height) != (w, h):
                image = common_upscale(image.movedim(-1, 1), width, height,
                                       "area", "disabled").movedim(1, -1)
            refs[f"image_{i-1}"] = image
        if not refs:
            raise ValueError("Connect image_1.")

        def encode(text):
            throw_exception_if_processing_interrupted()
            return TextEncodeMOSSImageEdit.execute(
                clip=model, prompt=text, edit_format="Moss-Image-Edit",
                images=refs, vae=encoder,
            )[0]

        def picture(match):
            number = int(match.group(1))
            if not 1 <= number <= len(refs):
                raise ValueError(f"Missing reference image_{number}.")
            return f"Picture {number}"

        texts = [re.sub(r"<image(\d+)>", picture, t, flags=re.I) for t in texts]
        negative = encode(_one(negative_prompt, "negative_prompt"))
        positives = [encode(t) for t in texts]
        report = (f"{len(texts)} prompts · {len(refs)} refs · {len(encoder.cache)} VAE encodes · "
                  f"{perf_counter() - start:.2f}s (wall clock)")
        LOG.info("[10sorLabs MOSS] %s", report)
        return io.NodeOutput(positives, negative, report)
