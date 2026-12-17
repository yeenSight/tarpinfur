#!/bin/sh
set -eu

case "${STRAPI_JETON:-}" in
  ''|*[!A-Za-z0-9._~-]*)
    echo "STRAPI_JETON est vide ou contient des caractères non autorisés" >&2
    exit 1
    ;;
esac
