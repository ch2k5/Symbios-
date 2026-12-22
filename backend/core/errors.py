"""Errors carry a code. The interface translates the code, so no text is sent here."""

from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class Problem(APIException):
    def __init__(self, code: str, status: int = 400, field: str | None = None, **params):
        super().__init__(detail=code)
        self.status_code = status
        self.body = {"code": code, "field": field, "params": params}


def handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, Problem):
        response.data = exc.body
        return response
    codes = {401: "not_signed_in", 403: "forbidden", 404: "not_found", 429: "too_many_attempts"}
    response.data = {
        "code": codes.get(response.status_code, "invalid"),
        "field": None,
        "params": {},
        "detail": response.data,
    }
    return response
