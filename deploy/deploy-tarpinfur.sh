#!/usr/bin/env bash
set -euo pipefail

cd /opt/tarpinfur

if [ ! -f .env ]; then
  echo "/opt/tarpinfur/.env est absent : copier .env.example et le remplir." >&2
  exit 1
fi

# Ancien conteneur (compose historique) : il occupe le port 3000.
if docker ps -a --format '{{.Names}}' | grep -qx tarpinfur-web; then
  docker rm -f tarpinfur-web
fi

docker compose pull

# Pas de jeton : premier démarrage, seuls Strapi et la base sont lancés.
if ! grep -Eq '^STRAPI_JETON=.+' .env; then
  docker compose up -d database strapi
  echo "STRAPI_JETON vide : créer le jeton dans l'admin Strapi, le mettre dans .env, puis relancer." >&2
  exit 0
fi

# Jamais de "down -v" : les volumes postgres-data-19 et strapi-uploads doivent persister.
docker compose up -d --remove-orphans
docker image prune -f
