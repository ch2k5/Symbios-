"""Push notifications, via Expo's push service.

Expo relays to APNs and FCM, so there are no platform credentials to manage
here. A token looks like `ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]`.

Note: Expo Go cannot receive push notifications on recent SDKs. Testing this
needs a development build (`npx expo run:android`) or an EAS build.
"""

import logging

import httpx

from .config import settings

log = logging.getLogger("qatra.push")

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

#: Tokens Expo tells us are dead, so the caller can delete them.
DEAD_TOKEN_ERRORS = {"DeviceNotRegistered"}


def looks_like_expo_token(token: str) -> bool:
    return token.startswith(("ExponentPushToken[", "ExpoPushToken["))


def send(
    tokens: list[str],
    *,
    title: str,
    body: str,
    data: dict | None = None,
) -> list[str]:
    """Send one message to many tokens. Returns the tokens that are dead.

    Never raises: a failed notification must not fail the action that caused
    it. Problems are logged and the caller carries on.
    """
    tokens = [t for t in dict.fromkeys(tokens) if looks_like_expo_token(t)]
    if not tokens:
        return []

    if settings.push_backend == "null":  # tests
        return []

    if settings.push_backend == "console":
        log.warning("PUSH (console backend) to %d device(s): %s — %s", len(tokens), title, body)
        return []

    messages = [
        {
            "to": token,
            "title": title,
            "body": body,
            "sound": "default",
            "priority": "high",
            "channelId": "default",
            **({"data": data} if data else {}),
        }
        for token in tokens
    ]

    headers = {"accept": "application/json", "content-type": "application/json"}
    if settings.expo_access_token:
        headers["authorization"] = f"Bearer {settings.expo_access_token}"

    dead: list[str] = []
    try:
        with httpx.Client(timeout=15) as client:
            response = client.post(EXPO_PUSH_URL, json=messages, headers=headers)
            response.raise_for_status()
            payload = response.json()
    except Exception:  # noqa: BLE001 - delivery is best-effort
        log.exception("push delivery failed for %d token(s)", len(tokens))
        return []

    for token, receipt in zip(tokens, payload.get("data", []), strict=False):
        if receipt.get("status") == "error":
            code = (receipt.get("details") or {}).get("error")
            log.warning("push rejected for %s: %s", token[-12:], receipt.get("message"))
            if code in DEAD_TOKEN_ERRORS:
                dead.append(token)

    return dead
