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
