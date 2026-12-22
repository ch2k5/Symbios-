"""Days that change the work of a workshop in Algeria. Moon-based dates can move by a day."""

from datetime import date, timedelta
from functools import lru_cache

FIXED = {(1, 1), (1, 12), (5, 1), (7, 5), (11, 1)}
EID = {date(2025, 3, 30), date(2025, 3, 31), date(2025, 6, 6), date(2025, 6, 7), date(2026, 3, 20), date(2026, 3, 21),
       date(2026, 5, 27), date(2026, 5, 28), date(2027, 3, 10), date(2027, 3, 11), date(2027, 5, 16), date(2027, 5, 17)}
RAMADAN = [(date(2025, 3, 1), date(2025, 3, 29)), (date(2026, 2, 18), date(2026, 3, 19)), (date(2027, 2, 8), date(2027, 3, 9))]


@lru_cache(None)
def holiday(day: date) -> bool:
    return (day.month, day.day) in FIXED or day in EID


@lru_cache(None)
def ramadan(day: date) -> bool:
    return any(a <= day <= b for a, b in RAMADAN)


def days(first: date, count: int) -> list[date]:
    return [first + timedelta(days=i) for i in range(count)]
