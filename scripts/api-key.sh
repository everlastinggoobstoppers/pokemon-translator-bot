#!/usr/bin/env bash
# Manage API keys for the Pokémon translator web API on Fly.io.
#
#   scripts/api-key.sh list                 Show which clients have a key (names only)
#   scripts/api-key.sh add <client>         Create a key for a new client
#   scripts/api-key.sh rotate <client>      Replace a client's key (the old one stops working)
#   scripts/api-key.sh revoke <client>      Remove a client's key
#   scripts/api-key.sh show <client>        Print a client's key from 1Password
#
# Options (before the command):
#   -a <app>          Fly app (default: the "app" line in fly.toml)
#   --vault <name>    1Password vault for saved keys (default: Private)
#   --print           Don't use 1Password; print the new key once instead
#
# Each key is stored as its own Fly secret, API_KEY_<CLIENT>, so one client can be changed
# or revoked without knowing the others. Fly never shows secret values again, so new keys
# are saved in 1Password (needs the `op` CLI) or printed once with --print.
# Client names: lowercase letters, digits and underscores, e.g. streamelements, collab_bot.
set -euo pipefail

cd "$(dirname "$0")/.."
APP=$(sed -n 's/^app *= *"\(.*\)"/\1/p' fly.toml | head -1)
VAULT=Private
PRINT=0

while [ $# -gt 0 ]; do
  case "$1" in
    -a) APP="$2"; shift 2 ;;
    --vault) VAULT="$2"; shift 2 ;;
    --print) PRINT=1; shift ;;
    *) break ;;
  esac
done

CMD="${1:-}"
CLIENT="${2:-}"
die() { echo "Error: $*" >&2; exit 1; }
need_client() {
  [ -n "$CLIENT" ] || die "give a client name, e.g. $0 $CMD streamelements"
  echo "$CLIENT" | grep -Eq '^[a-z0-9_]+$' || die "client names use lowercase letters, digits and underscores only"
}
[ -n "$APP" ] || die "no Fly app found; pass -a <app>"
command -v fly >/dev/null || die "flyctl is not installed (brew install flyctl)"

secret_name() { echo "API_KEY_$(echo "$CLIENT" | tr '[:lower:]' '[:upper:]')"; }
item_title() { echo "Pokémon translator API key - $CLIENT ($APP)"; }
use_op() { [ "$PRINT" = 0 ] && command -v op >/dev/null; }

set_key() {
  local key
  key=$(openssl rand -hex 24)
  if use_op; then
    if op item get "$(item_title)" --vault "$VAULT" >/dev/null 2>&1; then
      op item edit "$(item_title)" --vault "$VAULT" "credential=$key" >/dev/null
    else
      op item create --category "API Credential" --vault "$VAULT" --title "$(item_title)" \
        "credential=$key" "hostname=https://$APP.fly.dev/translate" >/dev/null
    fi
    echo "Saved the key in 1Password: \"$(item_title)\" (vault: $VAULT)."
  elif [ "$PRINT" = 0 ]; then
    die "the 1Password CLI (op) isn't installed; rerun with --print to show the key once instead"
  fi
  # Send the secret on stdin so it never appears in the process list or shell history.
  printf '%s=%s\n' "$(secret_name)" "$key" | fly secrets import -a "$APP"
  echo "Set $(secret_name) on $APP. The app restarts to pick it up."
  if [ "$PRINT" = 1 ]; then
    echo
    echo "Key for $CLIENT (shown only now, store it somewhere safe):"
    echo "$key"
  fi
}

case "$CMD" in
  list)
    secrets=$(fly secrets list -a "$APP")
    if echo "$secrets" | grep -q 'API_KEY_'; then
      echo "$secrets" | grep -E 'NAME|API_KEY_'
    else
      echo "No API keys set: the API is open to anyone."
    fi
    ;;
  add|rotate)
    need_client
    if [ "$CMD" = add ] && fly secrets list -a "$APP" | grep -q "$(secret_name) "; then
      die "$CLIENT already has a key; use rotate to replace it"
    fi
    set_key
    if [ "$CMD" = rotate ]; then
      echo "Update the key wherever $CLIENT uses it; the old key no longer works."
    fi
    ;;
  revoke)
    need_client
    fly secrets unset -a "$APP" "$(secret_name)"
    echo "Revoked $CLIENT. If it was the last key, the API is now open to anyone."
    if use_op && op item get "$(item_title)" --vault "$VAULT" >/dev/null 2>&1; then
      echo "The 1Password item \"$(item_title)\" was kept; delete it there if you no longer need it."
    fi
    ;;
  show)
    need_client
    use_op || die "show needs the 1Password CLI (op)"
    op item get "$(item_title)" --vault "$VAULT" --fields credential --reveal
    ;;
  *)
    sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
