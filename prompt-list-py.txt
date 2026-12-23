"""10sorLabs Prompt List — one string per downstream execution."""
import json


def build_prompts(config):
    if not isinstance(config, str):
        raise ValueError("Expected a serialized Prompt List.")
    data = json.loads(config)
    if not isinstance(data, dict):
        raise ValueError("Invalid Prompt List.")
    prefix = data.get("prepend_text", "")
    body = data.get("multiline_text", "")
    suffix = data.get("append_text", "")
    start = data.get("start_index", 0)
    limit = data.get("max_rows", 0)
    if not all(isinstance(v, str) for v in (prefix, body, suffix)):
        raise ValueError("Prompt fields must contain text.")
    if any(type(n) is not int or n < 0 for n in (start, limit)):
        raise ValueError("Start and limit must be non-negative integers.")
    rows = [s.strip() for s in body.replace("\r", "\n").split("\n") if s.strip()]
    if not rows:
        raise ValueError("Enter at least one non-empty prompt.")
    if start >= len(rows):
        raise ValueError(f"Start index must be between 0 and {len(rows) - 1}.")
    selected = rows[start:start + limit if limit else None]
    prompts = [" ".join(filter(None, (prefix.strip(), row, suffix.strip())))
               for row in selected]
    return prompts, selected


class PromptList:
    CATEGORY = "10sorLabs"
    DESCRIPTION = ("Connect prompt to a text encoder. Each non-empty line runs once. "
                   "Start is zero-based. Limit 0 selects all remaining prompts.")
    FUNCTION = "make_list"
    RETURN_TYPES = ("STRING", "STRING", "STRING")
    RETURN_NAMES = ("prompt", "body_text", "show_help")
    OUTPUT_IS_LIST = (True, True, False)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"config": ("TENSORLABS_PROMPTS", {})}}

    @classmethod
    def VALIDATE_INPUTS(cls, config):
        try:
            build_prompts(config)
        except (ValueError, RecursionError) as error:
            return str(error)
        return True

    def make_list(self, config):
        prompts, rows = build_prompts(config)
        return prompts, rows, self.DESCRIPTION
