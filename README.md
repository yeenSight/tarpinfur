# Tarpinfur

## Déploiement Docker

Le fichier `docker-compose.yml` définit quatre services : `gateway` (proxy Nginx),
`app` (site), `strapi` (CMS et API) et `database` (PostgreSQL). Les données PostgreSQL et les médias
envoyés à Strapi sont conservés dans les volumes Docker `postgres-data-19` et
`strapi-uploads`. PostgreSQL 19 n'est pas exposé sur le réseau de l'hôte ; Strapi
écoute uniquement sur `127.0.0.1:1337`. Le proxy du site écoute sur
`127.0.0.1:3000` ; il ne remplace pas un reverse proxy HTTPS.

PostgreSQL 19 est choisi ici, mais la documentation Strapi recommande la
version 17 et ne confirme pas explicitement la compatibilité avec la 19.
Vérifier le fonctionnement de Strapi avant toute mise en production.

### Premier démarrage

Sur le VPS disposant de Docker Compose, récupérer le dépôt, copier
`.env.example` vers `.env`, limiter son accès (`chmod 600 .env`), puis remplacer
les valeurs d'exemple par des secrets indépendants et aléatoires, différents
de ceux du développement. Par exemple, `openssl rand -hex 32`
génère un secret ; pour `APP_KEYS`, utiliser deux valeurs distinctes séparées
par une virgule. Le fichier reste sur le VPS, hors Git et hors des images.
Les secrets GitHub Actions ne sont pas transmis automatiquement aux conteneurs.
Conserver les clés et sels Strapi stables entre les déploiements : les changer
peut invalider les sessions, jetons ou données chiffrées.

```sh
cp .env.example .env
# Éditer .env : laisser STRAPI_JETON vide pour le premier démarrage.
chmod 600 .env
docker compose up -d --build strapi
```

Créer le compte administrateur Strapi, puis un jeton API **Custom** autorisant
seulement `event.find` et `event.findOne`. Ajouter sa valeur dans
`STRAPI_JETON` dans le `.env` du VPS, sans la publier ni l'afficher dans les
logs. Ensuite démarrer les autres services :

```sh
docker compose up -d --build
docker compose ps
```

Le site est accessible sur `127.0.0.1:3000` du VPS. Pour l'administration Strapi, accéder
à `http://localhost:1337/admin` depuis le serveur, ou utiliser un tunnel SSH
(`ssh -L 1337:127.0.0.1:1337 utilisateur@serveur`) puis ouvrir cette adresse
localement. Pour un accès public, configurer sur le serveur un reverse proxy
HTTPS séparé et protéger l'administration.

Le planning utilise l'API du modèle `event` de Strapi. Les modèles et autres
changements du projet Strapi doivent être intégrés à l'image avant leur
déploiement en production.

### Développement de Strapi

Les Dockerfiles de production (`Dockerfile` et `strapi/Dockerfile`) restent
inchangés. Pour développer le site React et Strapi, les Dockerfiles et le Compose
de développement montent les sources et activent le rechargement à chaud. Créer
un jeton API Strapi personnalisé avec uniquement les permissions `find` et
`findOne` du type `event`, puis le renseigner dans `STRAPI_JETON` dans
`.env`. Si Strapi n'est pas encore démarré, le lancer d'abord avec
`docker compose up -d --build strapi` et créer le jeton dans son administration.
Ensuite lancer :

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Cette commande démarre aussi PostgreSQL si nécessaire. Le site React est
disponible sur `http://localhost:5173` et Strapi sur
`http://localhost:1337/admin`. Arrêter avec `Ctrl+C`, puis arrêter les services
avec `docker compose -f docker-compose.yml -f docker-compose.dev.yml down` (sans
`-v` pour conserver les données).

### Événements Strapi

Dans l'administration Strapi, créer les événements dans Content Manager et les
publier : les brouillons ne sont pas visibles sur le site. En développement,
le jeton API permet de consulter les événements sans accorder `find` et
`findOne` au rôle Public.

Le planning affiche les champs `Titre`, `Date` et `Lieu`. Le détail affiche
aussi `Description`, `Image` et `Inscription`. La description est du texte
brut ; les retours à la ligne sont conservés. Pour un lien d'inscription,
saisir une URL complète commençant par `https://` ou `http://`. Les dates sont
affichées dans le fuseau horaire du navigateur. Les événements précédemment
présents dans `src/resources/data/event.json` ne sont pas importés
automatiquement : les recréer dans Strapi si nécessaire.

En développement, Vite transmet `/api` et `/uploads` à Strapi et ajoute le
jeton côté serveur aux requêtes GET de liste et de détail des événements. Le
jeton ne doit pas être exposé au navigateur. Les événements restent néanmoins
accessibles à tous via le proxy.

En production, le service Nginx `gateway` transmet le site à `app` et `/api` ainsi
que `/uploads` à Strapi. Il ajoute `STRAPI_JETON` uniquement aux requêtes GET
de liste et de détail des événements. Configurer le reverse proxy HTTPS externe
pour envoyer **toutes** les requêtes du site, y compris `/api` et `/uploads`,
à `127.0.0.1:3000`, et non directement à Strapi. Après modification du jeton,
recréer le proxy avec `docker compose up -d --no-deps gateway`.
Ce jeton ne rend pas les événements privés : le proxy les expose publiquement.
Nginx génère sa configuration à partir du jeton au démarrage : ne pas afficher
sa configuration générée ni la transmettre dans des logs.

### Transférer les données Strapi

Le modèle `event` est déjà dans `strapi/src/api/event` : il doit être présent
dans le dépôt et dans l'image Strapi de production. Pour transférer aussi les
événements et les médias, utiliser les commandes Strapi avec la même version
et les mêmes schémas en local et sur le VPS. Les commandes ci-dessous
transfèrent contenu et médias, mais excluent la configuration (notamment les
webhooks) pour conserver celle de production. Les comptes administrateurs et
les jetons API ne sont pas exportés.
Ne pas committer l'archive ; elle contient les données de l'instance.

Depuis le dossier du dépôt en local, avec Strapi démarré, arrêter les
modifications de contenu pendant l'export, puis choisir une clé de chiffrement
forte quand Strapi la demande :

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec strapi npm exec -- strapi export --exclude config --file /tmp/strapi-export
docker cp tarpinfur-strapi:/tmp/strapi-export.tar.gz.enc ./strapi-export.tar.gz.enc
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec strapi rm /tmp/strapi-export.tar.gz.enc
```

Transférer l'archive chiffrée sur le VPS par `scp` ; transmettre sa clé
séparément. Sur le VPS, depuis le dossier du dépôt, effectuer une sauvegarde
de la base et des médias avant toute restauration. **L'import remplace les
données et les médias existants de l'instance cible.** Arrêter Strapi pendant
l'import, puis lancer un conteneur temporaire avec la base disponible :

```sh
docker compose stop strapi
docker compose up -d database
docker compose run --rm --no-deps -v "$PWD/strapi-export.tar.gz.enc:/tmp/strapi-export.tar.gz.enc:ro" --entrypoint npm strapi exec -- strapi import --exclude config -f /tmp/strapi-export.tar.gz.enc
docker compose up -d strapi
```

Saisir la clé et confirmer l'import lorsque Strapi le demande. Vérifier les
événements, les images et les permissions, puis supprimer les copies d'archive
quand elles ne sont plus nécessaires. Créer séparément un compte administrateur
et un jeton API de production ; ne pas réutiliser le jeton local.
Voir la documentation Strapi [export](https://docs.strapi.io/cms/data-management/export)
et [import](https://docs.strapi.io/cms/data-management/import).

### Mise à jour indépendante

Depuis le répertoire du dépôt sur le serveur, après avoir récupéré les fichiers
à jour :

```sh
# Site : récupérer l'image publiée, puis remplacer seulement ce conteneur.
docker compose pull app
docker compose up -d --no-deps app

# Proxy : reconstruire après une modification des fichiers nginx.
docker compose build gateway
docker compose up -d --no-deps gateway

# Strapi : reconstruire son image et remplacer seulement ce conteneur.
docker compose build strapi
docker compose up -d --no-deps strapi

# PostgreSQL : mettre à jour l'image de la même version majeure uniquement.
docker compose pull database
docker compose up -d --no-deps database
```

`--no-deps` suppose que la base est déjà démarrée pour Strapi. Un redémarrage
de PostgreSQL interrompt temporairement les connexions à Strapi. Sauvegarder
régulièrement la base **et** les médias avant les mises à jour ; ne pas
utiliser `docker compose down -v`, qui supprime les volumes. Changer les
identifiants dans `.env` ne modifie pas un utilisateur PostgreSQL déjà
initialisé : une rotation nécessite aussi une modification dans PostgreSQL.
Une mise à niveau majeure de PostgreSQL nécessite une migration des données.
Si un volume PostgreSQL 16 ou 17 existe déjà, le nouveau volume
`postgres-data-19` démarre vide : sauvegarder la base précédente et restaurer
ses données dans ce nouveau volume avant de démarrer Strapi. Ne pas réutiliser
directement le répertoire de données de l'ancienne version.

Le workflow GitHub construit et publie les trois images (site, `gateway`, Strapi) sur GHCR,
copie `docker-compose.yml` et `deploy/deploy-tarpinfur.sh` dans `/opt/tarpinfur` sur le VPS,
puis exécute ce script. Le `.env` reste sur le VPS. Le script supprime l'ancien conteneur
`tarpinfur-web` et, tant que `STRAPI_JETON` est vide, ne démarre que Strapi et la base.
Le nginx de l'hôte (HTTPS) se configure avec `deploy/nginx-host.conf.example`.

Référence : [installation Docker de Strapi](https://docs.strapi.io/cms/installation/docker).

## Développement du site

Ce projet utilise React, TypeScript et Vite.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
# tarpinfur
