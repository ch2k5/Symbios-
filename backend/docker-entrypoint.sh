#!/bin/sh
# Migrate, then fill an empty demo database once, so a fresh `docker compose up` shows a working system.
set -e
python manage.py migrate --noinput
# --no-imports matters: without it the shell prints "N objects imported automatically"
# before the answer, the test never matches, and an empty database is never filled.
if [ "$DEMO_MODE" = "1" ] && [ "$(python manage.py shell --no-imports -c 'from core.models import Site; print(Site.objects.exists())')" = "False" ]; then
  python manage.py seed_demo --yes
fi
exec "$@"
