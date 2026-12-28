#!/usr/bin/env bash
# End-to-end check of both demos. Usage: demos/check.sh [base-url]
set -u
BASE="${1:-http://localhost:3000}"
A="$BASE/demo/abiball"
S="$BASE/demo/schluesselerlebnis"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
failed=0

check() { # description, command...
    local name=$1
    shift
    if "$@" >/dev/null 2>&1; then echo "ok    $name"; else echo "FAIL  $name"; failed=1; fi
}
get() { curl -sS --max-time 20 -c "$TMP/jar" -b "$TMP/jar" "$@"; }
status() { get -o /dev/null -w '%{http_code}' "$@"; }
csrf() { grep -o 'name="_csrf" value="[0-9a-f]*"' "$1" | head -1 | cut -d'"' -f4; }

check "/demo/abiball redirects to the slash" \
    test "$(get -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/demo/abiball")" = "301 $A/"

# A host without a port, as behind the TLS proxy. Public addresses already have one.
case "$BASE" in https:*) host=() ;; *) host=(-H "Host: example.org") ;; esac
for path in abiball schluesselerlebnis/erlebnis/1; do
    check "redirect without internal port: $path" \
        grep -qi "^location: /demo/$path/" <(curl -sSI --max-time 20 "${host[@]}" "$BASE/demo/$path")
done

check "login page 200" test "$(status "$A/login.php")" = 200
get -o "$TMP/login" "$A/login.php"
check "login page shows the demo login" grep -q "abiball-demo" "$TMP/login"
check "Bootstrap comes from this server" test "$(status "$A/assets/vendor/bootstrap.min.css")$(grep -c cdn.jsdelivr "$TMP/login")" = 2000
get -o "$TMP/landing" "$A/index.php"
check "countdown ends in 30 days at 18:00" grep -q "getDate() + 30)).setHours(18, 0, 0, 0)" "$TMP/landing"

check "login with the demo code leads to the dashboard" test "$(get -o /dev/null -w '%{redirect_url}' \
    --data-urlencode "_csrf=$(csrf "$TMP/login")" -d identifier=DEMO1S -d password=abiball-demo "$A/login.php")" = "$A/dashboard.php"
get -o "$TMP/dash" "$A/dashboard.php"
check "dashboard shows the demo guest" grep -q "Alex Muster" "$TMP/dash"
check "dashboard has no link outside /demo" \
    test -z "$(grep -oE '(href|src|action)="/[^"]*' "$TMP/dash" | grep -vE '="/(demo|cdn-cgi)/')"

check "no image or asset path outside /demo (data attributes, scripts)" \
    test -z "$(grep -E "[\"'\`]/(images|assets)/" "$TMP/dash")"

check "password change is blocked" test "$(get -o /dev/null -w '%{redirect_url}' \
    --data-urlencode "_csrf=$(csrf "$TMP/dash")" -d current_password=abiball-demo -d new_password=changed123 -d new_password2=changed123 \
    "$A/dashboard/dashboard_password_change.php")" = "$A/dashboard.php?demo=blocked"
check "admin pages are blocked" test "$(status "$A/admin/admin_login.php")" = 403

for path in storage/data/participants.csv ../storage/data/participants.csv %2e%2e/storage/data/participants.csv; do
    check "storage not reachable: $path" test "$(status --path-as-is "$A/$path")" = 404
done
check "unknown /demo path is not the portfolio" test "$(status "$BASE/demo/nothing")" = 404

check "schluesselerlebnis index 200" test "$(status "$S/")" = 200
check "schluesselerlebnis /erlebnis/1/ 200" test "$(status "$S/erlebnis/1/")" = 200
get "$S/" "$S/erlebnis/1/" >"$TMP/next"
assets=$( { grep -oE '/demo/schluesselerlebnis/[^"\\ ]+\.(js|css|png|svg|ico)[^"\\ ]*' "$TMP/next"
    printf '/demo/schluesselerlebnis/%s\n' schluessel.png trophaee.png ssc-logo.svg; } | sort -u)
check "assets are referenced below the base path" grep -q "_next/" <<<"$assets"
for asset in $assets; do
    check "asset $asset" test "$(status "$BASE$asset")" = 200
done

exit $failed
