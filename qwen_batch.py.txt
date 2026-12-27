"""10sorLabs Qwen Image 2.1 batch conditioning. No persistent tensor cache."""
import logging
from time import perf_counter

from comfy_api.latest import io

LOG = logging.getLogger(__name__)


def _one(value, label):
    if not isinstance(value, (tuple, list)):
        return value
    if len(value) != 1:
        raise ValueError(f"{label} must be shared across the list. Connect one value.")
    return value[0]


class _Capture:
    """Observe the installed encoder's first positive call without patching CLIP."""
    def __init__(self, clip, clock):
        self.clip = clip
        self.clock = clock
        self.times = []
        self.options = None

    def tokenize(self, text, *args, **kwargs):
        self.times.append(self.clock())
        if self.options is None:
            self.options = (args, dict(kwargs))
        return self.clip.tokenize(text, *args, **kwargs)

    def __getattr__(self, name):
        return getattr(self.clip, name)


class QwenBatch(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="TenSorLabsQwenBatch",
            display_name="10sorLabs Qwen 2.1 Prompt Encoder",
            category="10sorLabs",
            description="Connect Prompt List to prompt. One shared set of references per run. "
                        "Use a latent batch size of 1 for one image per prompt.",
            is_input_list=True,
            inputs=[
                io.Clip.Input("clip"),
                io.String.Input("prompt", force_input=True),
                io.Vae.Input("vae"),
                io.Autogrow.Input("images", template=io.Autogrow.TemplateNames(
                    io.Image.Input("image"), names=[f"image_{i}" for i in range(1, 17)], min=0)),
                io.String.Input("negative_prompt", multiline=True, default=""),
                io.Int.Input("resolution", default=1024, min=0, max=4096, step=32,
                             tooltip="Reference pixel budget per image. Zero keeps native size rounded to 32."),
                io.Boolean.Input("profile", default=False, advanced=True,
                                 tooltip="Synchronize CUDA for more accurate stage timings. May slow down the run."),
            ],
            outputs=[
                io.Conditioning.Output(display_name="positive", is_output_list=True),
                io.Conditioning.Output(display_name="negative"),
                io.Latent.Output(display_name="latent"),
                io.String.Output(display_name="timing"),
            ],
        )

    @classmethod
    def execute(cls, clip, prompt, vae, negative_prompt="", resolution=1024,
                images=None, profile=False):
        import torch
        import node_helpers
        from comfy_extras.nodes_qwen import TextEncodeQwenImage21 as Native

        texts = [prompt] if isinstance(prompt, str) else list(prompt)
        if not texts or any(not isinstance(t, str) or not t.strip() for t in texts):
            raise ValueError("Connect a non-empty STRING list to prompt.")
        model = _one(clip, "clip")
        encoder = _one(vae, "vae")
        negative = _one(negative_prompt, "negative_prompt")
        size = _one(resolution, "resolution")
        sync = _one(profile, "profile") and torch.cuda.is_available()
        refs = {}
        for key, value in (_one(images, "images") or {}).items():
            if value is None or (isinstance(value, list) and not value):
                continue
            image = _one(value, key)
            if image is None:
                continue
            if len(image.shape) != 4 or image.shape[0] != 1:
                raise ValueError(f"{key}: use one still image per socket.")
            refs[key] = image

        def clock():
            if sync:
                torch.cuda.synchronize()
            return perf_counter()

        capture = _Capture(model, clock)
        start = clock()
        # Delegate resizing, alpha handling, VAE and the first pair to ComfyUI.
        first, neg, latent = Native.execute(
            clip=capture, prompt=texts[0], negative_prompt=negative,
            vae=encoder, resolution=size, images=refs,
        ).result
        end_first = clock()
        if len(capture.times) != 2 or capture.options is None:
            raise RuntimeError("Unsupported Qwen encoder version. Use the original node.")
        args, kwargs = capture.options
        ref_latents = first[0][1].get("reference_latents")
        if refs and (not ref_latents or len(ref_latents) != len(refs)):
            raise RuntimeError("Unexpected Qwen reference metadata. Use the original node.")
        if refs and "images" not in kwargs:
            raise RuntimeError("This version uses an incompatible visual tokenizer.")
        positives = [first]
        prep, pos = capture.times
        elapsed = [pos - prep]
        for text in texts[1:]:
            from comfy.model_management import throw_exception_if_processing_interrupted
            throw_exception_if_processing_interrupted()
            t = clock()
            tokens = model.tokenize(text, *args, **kwargs)
            cond = model.encode_from_tokens_scheduled(tokens)
            if ref_latents:
                cond = node_helpers.conditioning_set_values(
                    cond, {"reference_latents": ref_latents}, append=True)
            positives.append(cond)
            del tokens
            elapsed.append(clock() - t)

        report = (f"{len(texts)} prompts · {len(refs)} refs · "
                  f"prep + VAE {prep-start:.2f}s · negative + setup {end_first-pos:.2f}s · "
                  f"positive {sum(elapsed):.2f}s · total {clock()-start:.2f}s "
                  f"({'CUDA sync' if sync else 'wall clock'})")
        LOG.info("[10sorLabs] %s | positive per prompt: %s", report,
                 ", ".join(f"{n:.2f}s" for n in elapsed))
        return io.NodeOutput(positives, neg, latent, report)
