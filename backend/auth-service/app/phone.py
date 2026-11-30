"""Indian mobile number validation and E.164 normalization."""

import re

INDIAN_MOBILE_REGEX = re.compile(r"^[6-9]\d{9}$")
STRIP_SEPARATORS_REGEX = re.compile(r"[\s\-().]+")


def normalize_indian_phone(raw_phone: str) -> str:
    """Validate an Indian mobile number and return it in E.164 format (+91XXXXXXXXXX).

    Accepted input forms (spaces, hyphens, parentheses allowed):
    - 10-digit local: 9876543210
    - With leading 0: 09876543210
    - With country code: 919876543210 or +919876543210
    """
    if not raw_phone or not raw_phone.strip():
        raise ValueError("Phone number is required.")

    cleaned = STRIP_SEPARATORS_REGEX.sub("", raw_phone.strip())

    if cleaned.startswith("+"):
        if not cleaned.startswith("+91"):
            raise ValueError("Only Indian phone numbers (+91) are supported.")
        subscriber = cleaned[3:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        subscriber = cleaned[2:]
    elif cleaned.startswith("0") and len(cleaned) == 11:
        subscriber = cleaned[1:]
    else:
        subscriber = cleaned

    if not INDIAN_MOBILE_REGEX.match(subscriber):
        raise ValueError(
            "Invalid Indian mobile number. Enter a 10-digit number starting with 6, 7, 8, or 9."
        )

    return f"+91{subscriber}"
