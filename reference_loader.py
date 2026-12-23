"""10sorLabs Reference Loader. Keep formats and capacity in sync with web/loader.js."""
import json
from pathlib import Path

import folder_paths

LIMIT = 32
FORMATS = {
    "image": "png jpg jpeg webp bmp tif tiff".split(),
    "video": "mp4 mov webm mkv m4v".split(),
    "audio": "wav flac mp3 ogg m4a aac opus".split(),
}


def parse_refs(raw):
    if not isinstance(raw, str) or len(raw) > 65536:
        raise ValueError("Invalid reference list")
    items = json.loads(raw)
    if not isinstance(items, list) or not 1 <= len(items) <= LIMIT:
        raise ValueError(f"Add 1–{LIMIT} references")
    root = Path(folder_paths.get_input_directory()).resolve()
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Invalid reference")
        kind, name = item.get("kind"), item.get("name")
        if (not isinstance(name, str) or not isinstance(kind, str)
                or any(c in name for c in "/\\:\x00")
                or Path(name).suffix.lower()[1:] not in FORMATS.get(kind, ())):
            raise ValueError("Invalid reference name or media type")
        relative = "10sorLabs/" + name
        path = (root / relative).resolve()
        if path.parent != root / "10sorLabs" or not path.is_file():
            raise ValueError(f"Missing input/10sorLabs/{name}. Replace the reference.")
        yield kind, relative, path


def decode(kind, relative, path):
    if kind == "image":
        from nodes import LoadImage
        return LoadImage().load_image(relative)[0]
    if kind == "video":
        from comfy_api.latest import InputImpl
        return InputImpl.VideoFromFile(str(path))
    from comfy_extras.nodes_audio import load
    waveform, rate = load(str(path))
    return {"waveform": waveform.unsqueeze(0), "sample_rate": rate}


class ReferenceLoader:
    CATEGORY = "10sorLabs"
    FUNCTION = "load"
    DESCRIPTION = "Drop images, videos or audio. Replace a reference to keep its connections."
    # Server validation uses unions. The editor exposes only populated, typed slots.
    RETURN_TYPES = ("IMAGE,VIDEO,AUDIO",) * LIMIT
    RETURN_NAMES = tuple(f"ref{i+1}" for i in range(LIMIT))

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"references": ("TENSORLABS_MEDIA", {})}}

    @classmethod
    def VALIDATE_INPUTS(cls, references):
        try:
            list(parse_refs(references))
        except (ValueError, OSError, TypeError) as error:
            return str(error)
        return True

    @classmethod
    def IS_CHANGED(cls, references):
        return tuple((rel, p.stat().st_mtime_ns, p.stat().st_size)
                     for _, rel, p in parse_refs(references))

    def load(self, references):
        items = list(parse_refs(references))
        values = []
        for kind, relative, path in items:
            try:
                values.append(decode(kind, relative, path))
            except Exception as error:
                raise RuntimeError(f"Cannot load {relative}: {error}") from error
        return tuple(values) + (None,) * (LIMIT - len(values))
