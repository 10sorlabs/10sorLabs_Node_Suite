from .reference_loader import ReferenceLoader
from .prompt_list import PromptList

NODE_CLASS_MAPPINGS = {
    "TenSorLabsReferenceLoader": ReferenceLoader,
    "TenSorLabsPromptList": PromptList,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    "TenSorLabsReferenceLoader": "10sorLabs Reference Loader",
    "TenSorLabsPromptList": "10sorLabs Prompt List",
}
WEB_DIRECTORY = "./web"
__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]

# Optional extension. An incompatible ComfyUI must not disable the other nodes.
try:
    from .qwen_batch import QwenBatch
    NODE_CLASS_MAPPINGS["TenSorLabsQwenBatch"] = QwenBatch
    NODE_DISPLAY_NAME_MAPPINGS["TenSorLabsQwenBatch"] = "10sorLabs Qwen 2.1 Prompt Encoder"
except Exception:
    import logging
    logging.exception("[10sorLabs] Qwen encoder unavailable. Check qwen_batch.py and ComfyUI version.")

# Keep the existing suite available if the optional dataset files are missing.
try:
    from .dataset_slots import DatasetSlots, DatasetSave
    NODE_CLASS_MAPPINGS.update({
        "TenSorLabsDatasetSlots": DatasetSlots,
        "TenSorLabsDatasetSave": DatasetSave,
    })
    NODE_DISPLAY_NAME_MAPPINGS.update({
        "TenSorLabsDatasetSlots": "10sorLabs Dataset Review",
        "TenSorLabsDatasetSave": "10sorLabs Dataset Save",
    })
except Exception:
    import logging
    logging.exception("[10sorLabs] Dataset tools unavailable. Check dataset_slots.py.")

# 10sorLabs Camera Simulator

try:
    from .camera_simulator import CameraSimulator

    NODE_CLASS_MAPPINGS.update({
        "TenSorLabsCameraSimulator": CameraSimulator,
    })

    NODE_DISPLAY_NAME_MAPPINGS.update({
        "TenSorLabsCameraSimulator": "10sorLabs Camera Simulator",
    })

except Exception:
    import logging

    logging.exception(
        "[10sorLabs] Camera Simulator unavailable. "
        "Check camera_simulator.py."
    )

try:
    from .moss_batch import MossBatch
    NODE_CLASS_MAPPINGS["TenSorLabsMossBatch"] = MossBatch
    NODE_DISPLAY_NAME_MAPPINGS["TenSorLabsMossBatch"] = "10sorLabs MOSS Image Prompt Encoder"
except ImportError:
    import logging
    logging.exception("[10sorLabs] MOSS encoder unavailable. Check moss_batch.py and ComfyUI.")
