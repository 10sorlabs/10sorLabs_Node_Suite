"""10sorLabs selective generation. Slots are 1-based positions in the incoming list."""
import hashlib
import json
import logging
import uuid


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class DatasetSlots:
    CATEGORY = "10sorLabs"
    FUNCTION = "select"
    INPUT_IS_LIST = True
    RETURN_TYPES = ("STRING", "TENSORLABS_PLAN")
    RETURN_NAMES = ("prompt", "plan")
    OUTPUT_IS_LIST = (True, False)
    DESCRIPTION = "Select prompt rows before Qwen. Connect plan directly to Dataset Save."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "prompts": ("STRING", {"forceInput": True}),
            "review": ("TENSORLABS_REVIEW", {}),
        }}

    def select(self, prompts, review):
        if not prompts or any(not isinstance(p, str) or not p.strip() for p in prompts):
            raise ValueError("Connect the prompt output of Prompt List.")
        if len(review) != 1:
            raise ValueError("Use one review panel per dataset.")
        state = json.loads(review[0])
        mode = state.get("mode")
        hashes = [digest(p) for p in prompts]
        if mode == "all":
            ids = list(range(1, len(prompts) + 1))
            previous = []
        elif mode == "selected":
            ids = state.get("picked", [])
            if not isinstance(ids, list) or not ids:
                raise ValueError("Tick at least one slot in Dataset Review, or choose Full run.")
            if any(type(i) is not int or not 1 <= i <= len(prompts) for i in ids):
                raise ValueError("The selection is out of range. Check your Prompt List.")
            ids = sorted(set(ids))
            previous = state.get("rows", [])
            if len(previous) != len(prompts):
                raise ValueError("Prompt count changed. Restore the original list or choose Full run.")
            chosen = set(ids)
            for i, row in enumerate(previous, 1):
                if i not in chosen and row.get("hash") != hashes[i-1]:
                    raise ValueError(f"Prompt #{i} changed. Tick that slot too or choose Full run.")
        else:
            raise ValueError("Missing review state. Reload the 10sorLabs extension.")
        logging.info("[10sorLabs] Selected %d/%d slots: %s", len(ids), len(prompts), ids)
        return ([prompts[i-1] for i in ids], {
            "ids": ids, "hashes": hashes, "previous": previous,
            "revision": state.get("revision", "initial"), "mode": mode,
        })


class DatasetSave:
    CATEGORY = "10sorLabs"
    OUTPUT_NODE = True
    INPUT_IS_LIST = True
    FUNCTION = "save"
    RETURN_TYPES = ()
    DESCRIPTION = "Save one PNG per selected prompt, preserving previous versions."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "images": ("IMAGE",),
            "plan": ("TENSORLABS_PLAN",),
            "filename_prefix": ("STRING", {"default": "10sorLabs/Dataset"}),
        }, "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"}}

    def save(self, images, plan, filename_prefix, prompt=None, extra_pnginfo=None):
        from nodes import SaveImage
        if len(plan) != 1 or len(filename_prefix) != 1:
            raise ValueError("Connect exactly one review plan and one filename prefix.")
        data = plan[0]
        ids = data["ids"]
        if len(images) != len(ids) or any(x.ndim != 4 or x.shape[0] != 1 for x in images):
            raise ValueError("Expected one image per slot. Set latent batch_size to 1 and check connections.")
        rows = list(data["previous"]) or [None] * len(ids)
        saver = SaveImage()
        version = uuid.uuid4().hex
        for slot, tensor in zip(ids, images):
            prefix = f"{filename_prefix[0]}_slot_{slot:03d}_{version[:10]}"
            meta = dict((extra_pnginfo or [None])[0] or {})
            meta["10sor_slot"] = slot
            result = saver.save_images(tensor, prefix, (prompt or [None])[0], meta)
            rows[slot-1] = {"file": result["ui"]["images"][0], "hash": data["hashes"][slot-1]}
        return {"ui": {"ten_sor_review": [{
            "rows": rows, "revision": version, "parent": data["revision"], "ids": ids,
        }]}}
