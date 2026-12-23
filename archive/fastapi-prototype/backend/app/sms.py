"""Where one-time codes are sent.

The MVP has no SMS gateway wired up, so the default backend logs the code.
Swap `send_code` for a real provider (and set SMS_BACKEND) when there is one;
nothing else in the codebase needs to change.
"""

import logging

from .config import settings
from .phone import to_e164

log = logging.getLogger("qatra.sms")


def send_code(phone_number: str, code: str) -> None:
    backend = settings.sms_backend

    if backend == "console":
        log.warning(
            "SMS (console backend) to %s: your Qatra code is %s",
            to_e164(phone_number),
            code,
        )
        return

    if backend == "null":  # tests
        return

    raise RuntimeError(
        f"Unknown SMS_BACKEND {backend!r}. Implement it in app/sms.py."
    )
