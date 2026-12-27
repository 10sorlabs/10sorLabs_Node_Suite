import io
import zlib
import numpy as np
import torch

from PIL import Image, ImageFilter


# Exposure, warmth, softness, motion,
# shadow noise, JPEG quality

PROFILES = {
    "Front Camera": (
        -0.12, .035, .48, .25, 4, 88
    ),

    "Indoor Selfie": (
        -0.28, .055, .65, .60, 6, 82
    ),

    "Low Light": (
        -0.72, .060, .62, .85, 11, 77
    ),

    "Night Story": (
        -0.32, -.018, .60, 1.15, 8, 79
    ),

    "Daylight": (
        0.03, .012, .32, .15, 3, 92
    ),
}


class CameraSimulator:

    CATEGORY = "10sorLabs"

    RETURN_TYPES = ("IMAGE",)

    FUNCTION = "apply"

    @classmethod
    def INPUT_TYPES(cls):

        def slider(default, maximum=1.0, minimum=0.0):

            return (
                "FLOAT",
                {
                    "default": default,
                    "min": minimum,
                    "max": maximum,
                    "step": 0.05
                }
            )

        return {
            "required": {

                "image": ("IMAGE",),

                "profile": (list(PROFILES),),

                "strength": slider(0.85),

                "exposure_ev": slider(
                    0.0, 1.5, -1.5
                ),

                "softness": slider(1.0, 2.0),

                "motion": slider(1.0, 2.0),

                "noise": slider(1.0, 2.0),

                "variation": slider(0.15),

                "short_edge": (
                    ["720", "1080", "540", "Original"],
                ),

                "output_size": (
                    ["Keep input", "Phone size"],
                ),

                "seed": (
                    "INT",
                    {
                        "default": 42,
                        "min": 0,
                        "max": 4294967295
                    }
                ),
            }
        }

    def apply(
        self,
        image,
        profile,
        strength,
        exposure_ev,
        softness,
        motion,
        noise,
        variation,
        short_edge,
        output_size,
        seed
    ):

        if strength == 0:
            return (image,)

        ev, warmth, blur, shake, grain, quality = (
            PROFILES[profile]
        )

        batch, h, w, channels = image.shape

        scale = (
            1
            if short_edge == "Original"
            else min(
                1,
                int(short_edge) / min(h, w)
            )
        )

        size = (
            max(1, round(w * scale)),
            max(1, round(h * scale))
        )

        target = (
            (w, h)
            if output_size == "Keep input"
            else size
        )

        result = torch.empty(
            (batch, target[1], target[0], channels),
            dtype=torch.float32
        )

        bicubic = Image.Resampling.BICUBIC

        for i, frame in enumerate(image):

            # Convert ComfyUI tensor to RGB

            raw = (
                frame.detach()
                .cpu()
                .float()
                .numpy()
                .clip(0, 1)
            )

            rgb = (
                raw[:, :, :3] * 255 + .5
            ).astype(np.uint8)

            # Stable per-image randomness

            rng = np.random.default_rng(
                seed ^ zlib.crc32(rgb.tobytes())
            )

            original = Image.fromarray(rgb)

            # Internal smartphone resolution

            small = original.resize(
                size,
                Image.Resampling.LANCZOS
            )

            x = np.asarray(
                small,
                dtype=np.float32
            ) / 255

            jitter = rng.uniform(
                -variation,
                variation
            )

            # Exposure simulation

            x *= 2 ** (
                (ev + exposure_ev + jitter) / 2.2
            )

            # White balance

            x *= np.array(
                [
                    1 + warmth,
                    1,
                    1 - warmth
                ],
                np.float32
            )

            x = x.clip(0, 1)

            def photo(a):

                return Image.fromarray(
                    (
                        a.clip(0, 1) * 255 + .5
                    ).astype(np.uint8)
                )

            factor = min(size) / 720

            p = photo(x)

            # Optical softness
            # Preserve stronger edges

            if softness:

                smooth = p.filter(
                    ImageFilter.GaussianBlur(
                        blur * softness * factor
                    )
                )

                y = np.asarray(
                    smooth,
                    dtype=np.float32
                ) / 255

                edge = np.max(
                    abs(x - y),
                    axis=2,
                    keepdims=True
                )

                x = y + (
                    x - y
                ) * np.minimum(edge * 5, .65)

            # Handheld camera motion

            if motion:

                angle = rng.uniform(0, np.pi)

                r = (
                    shake
                    * motion
                    * factor
                    * (1 + jitter)
                )

                dx = r * np.cos(angle)
                dy = r * np.sin(angle)

                pad = int(np.ceil(r)) + 1

                padded = photo(
                    np.pad(
                        x,
                        (
                            (pad, pad),
                            (pad, pad),
                            (0, 0)
                        ),
                        mode="edge"
                    )
                )

                center = x
                x = .42 * center

                for sign, weight in [
                    (1, .33),
                    (-1, .25)
                ]:

                    moved = padded.transform(
                        size,
                        Image.Transform.AFFINE,
                        (
                            1,
                            0,
                            pad + sign * dx,
                            0,
                            1,
                            pad + sign * dy
                        ),
                        bicubic
                    )

                    x += (
                        weight
                        * np.asarray(
                            moved,
                            np.float32
                        )
                        / 255
                    )

            # Smartphone sensor noise
            # Stronger in darker regions

            if noise:

                dark = 1 - x.mean(
                    axis=2,
                    keepdims=True
                )

                sigma = (
                    grain * noise / 255
                ) * (
                    .2 + dark ** 1.6
                )

                mono = rng.standard_normal(
                    dark.shape,
                    dtype=np.float32
                )

                color = rng.standard_normal(
                    x.shape,
                    dtype=np.float32
                )

                x += sigma * (
                    mono + .25 * color
                )

            # Social media JPEG compression

            with io.BytesIO() as buf:

                photo(x).save(
                    buf,
                    "JPEG",
                    quality=quality,
                    subsampling=2
                )

                buf.seek(0)

                with Image.open(buf) as jpg:

                    processed = (
                        jpg.convert("RGB")
                        .resize(target, bicubic)
                    )

            out = np.asarray(
                processed,
                np.float32
            ) / 255

            base = (
                raw[:, :, :3]
                if target == (w, h)
                else np.asarray(
                    small,
                    np.float32
                ) / 255
            )

            # Final strength blend

            result[i, :, :, :3] = torch.from_numpy(
                base + strength * (out - base)
            )

            # Preserve alpha channel

            if channels == 4:

                alpha = Image.fromarray(
                    raw[:, :, 3]
                ).resize(target)

                result[i, :, :, 3] = torch.from_numpy(
                    np.array(alpha).clip(0, 1)
                )

        return (result,)
