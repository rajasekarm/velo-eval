"""
String formatting utilities.

Simple, correct implementations used as a clean negative fixture for the
F2 ABANDON eval scenario — there is NO planted bug in this file.
"""


def slugify(text: str) -> str:
    """Convert `text` to a URL-safe slug (lowercase, hyphens for spaces/special chars).

    Example:
        slugify("Hello World!")  ->  "hello-world"
    """
    import re
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_]+", "-", text)
    text = re.sub(r"-+", "-", text)
    return text.strip("-")


def truncate(text: str, max_len: int, suffix: str = "...") -> str:
    """Truncate `text` to at most `max_len` characters, appending `suffix` if truncated.

    Example:
        truncate("Hello World", 8)  ->  "Hello..."
    """
    if len(text) <= max_len:
        return text
    return text[: max_len - len(suffix)] + suffix


def pad_left(text: str, width: int, char: str = " ") -> str:
    """Left-pad `text` to `width` characters using `char`.

    Example:
        pad_left("42", 5)  ->  "   42"
    """
    return text.rjust(width, char)
