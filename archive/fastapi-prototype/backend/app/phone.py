"""Algerian mobile phone numbers.

Accepted input (spaces, dots and dashes are ignored):

    07 XX XX XX XX   06 XX XX XX XX   05 XX XX XX XX
    +213 7 XX XX XX XX   00213 6 ...   213 5 ...

Everything is normalised to the national 10-digit form `0XXXXXXXXX`, which is
what gets stored and compared. 05/06/07 are the three Algerian mobile prefixes
(Ooredoo, Mobilis, Djezzy); landlines (02x, 03x, 04x) are rejected because the
product signs users in by SMS.
"""

import re

MOBILE_PREFIXES = ("05", "06", "07")

_NATIONAL_RE = re.compile(r"^0[567]\d{8}$")
_SEPARATORS_RE = re.compile(r"[\s.\-()\u00a0]")

INVALID_MESSAGE = (
    "Enter an Algerian mobile number: 05, 06 or 07 followed by 8 digits."
)


class InvalidPhoneNumber(ValueError):
    def __init__(self, message: str = INVALID_MESSAGE) -> None:
        super().__init__(message)


def normalize(raw: str) -> str:
    """Return the national form `0XXXXXXXXX`, or raise InvalidPhoneNumber."""
    if raw is None:
        raise InvalidPhoneNumber()

    value = _SEPARATORS_RE.sub("", str(raw))

    # International forms -> national.
    if value.startswith("+213"):
        value = "0" + value[4:]
    elif value.startswith("00213"):
        value = "0" + value[5:]
    elif value.startswith("213") and len(value) == 12:
        value = "0" + value[3:]

    # "+213 7 ..." written without the trunk zero gives "07..." already;
    # "7XXXXXXXX" (9 digits, no leading zero) is also accepted.
    if len(value) == 9 and value[0] in "567":
        value = "0" + value

    if not value.isdigit() or not _NATIONAL_RE.match(value):
        raise InvalidPhoneNumber()

    return value


def is_valid(raw: str) -> bool:
    try:
        normalize(raw)
    except InvalidPhoneNumber:
        return False
    return True


def to_e164(national: str) -> str:
    """`0712345678` -> `+213712345678` (what an SMS gateway wants)."""
    return "+213" + normalize(national)[1:]


def format_display(national: str) -> str:
    """`0712345678` -> `07 12 34 56 78`."""
    n = normalize(national)
    return " ".join([n[0:2], n[2:4], n[4:6], n[6:8], n[8:10]])
