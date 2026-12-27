#!/bin/sh
set -e

# New on every container start, never stored in the image or the repository.
export TICKET_QR_SECRET="$(php -r 'echo bin2hex(random_bytes(32));')"

php /opt/demo/seed.php
(while sleep 3600; do php /opt/demo/seed.php || echo "reseed failed" >&2; done) &

exec apache2-foreground
