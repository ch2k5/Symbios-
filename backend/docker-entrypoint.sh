#!/bin/sh
# Migrate, then fill an empty demo database once, so a fresh `docker compose up` shows a working system.
set -e
python manage.py migrate --noinput
if [ "$DEMO_MODE" = "1" ] && [ "$(python manage.py shell -c 'from core.models import Site; print(Site.objects.exists())')" = "False" ]; then
  python manage.py seed_demo --yes
fi
exec "$@"
