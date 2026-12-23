from .reference_loader import ReferenceLoader

NODE_CLASS_MAPPINGS = {"TenSorLabsReferenceLoader": ReferenceLoader}
NODE_DISPLAY_NAME_MAPPINGS = {"TenSorLabsReferenceLoader": "10sorLabs Reference Loader"}
WEB_DIRECTORY = "./web"
__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
