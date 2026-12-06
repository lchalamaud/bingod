# Bingo des citations

Appli de bingo multijoueur : chacun saisit son prénom, reçoit une grille tirée côté serveur, voit la liste des participants en direct, et une animation plein écran salue chaque bingo. Design issu de Claude Design (thème Quizzbox : le nom et le logo de l'entreprise ne doivent **jamais** apparaître sur le site). Voir aussi `README.md` (à tenir à jour avec ce fichier).

## Stack

- **Front** : React 18 + Vite (`src/`), compilé dans `dist/` au build de l'image.
- **Serveur** : Node 22, Express (API) + `ws` (WebSocket `/ws`), `server/index.js`. Il sert aussi `dist/`.
- **Docker seulement** : `Dockerfile` multi-étapes (build Vite puis image Node de production), deux façons de le lancer : `docker-compose.yml` pour le dev (projet `bingod`, conteneur `bingo`, image `bingod`, port publié) et `compose.prod.yml` pour la prod derrière Traefik (projet `bingod-prod`, conteneur `bingo-prod`, image `bingod:prod`, aucun port publié). Pas de `npm run dev` ni de Node sur la machine hôte.

## Commandes

Tout passe par le `Makefile` ; `make` seul affiche l'aide.

- `make up` (build si besoin, port **8080** par défaut ; `make up PORT=9000` ou `PORT=` dans `.env` ; crée d'abord `server/quotes.json` depuis l'exemple s'il manque), `make down`, `make restart`, `make build`
- `make quotes` : crée `server/quotes.json` en copiant `server/quotes.example.json`, seulement s'il n'existe pas (ne l'écrase jamais).
- `make logs` (suit les logs en continu, à ne pas lancer dans une commande qui doit se terminer : utiliser `docker logs --tail 50 bingo`), `make ps`, `make sh` (shell dans le conteneur), `make open` (navigateur, `explorer.exe` sous WSL)
- Modification de `src/`, `server/index.js` ou `package.json` : `make up` (reconstruit l'image).
- Modification de `server/quotes.json` (monté en lecture seule), de `.env` ou de `docker-compose.yml` : `make restart`.
- Tout redémarrage remet la partie à zéro (joueurs gardés en mémoire).
- **Prod (Traefik)** : `make prod-env` (crée `.env.production.local` depuis `.env.production.dist`, ne l'écrase jamais), `make prod-check` (fichier présent, `HOST_NAME` renseigné, compose valide), `make prod-build`, `make prod-up` (build si besoin, crée `server/quotes.json` s'il manque), `make prod-down`, `make prod-restart`, `make prod-logs`, `make prod-ps`, `make prod-sh`. Mêmes règles que le dev : `make prod-up` après un changement de code, `make prod-restart` après `server/quotes.json` ou `.env.production.local`.

Le `Makefile` reprend l'interface de `../secret-santa/secret-santa-back/Makefile` : sections `## —— <emoji> Titre ——…`, cible `help` identique (grep/awk/sed, sections en jaune, cibles en vert), descriptions `## …` **en anglais**, variables regroupées (Variables, Containers, Executables), commandes silencieuses (`@`). Toute nouvelle cible suit ce modèle, est ajoutée à `.PHONY` et documentée ici.

## Configuration du dev (`.env`, copié depuis `.env.example`)

Lu par docker compose (et par le `Makefile` pour `PORT`) :

- `PORT` : port de la machine hôte, 8080 par défaut (le serveur écoute sur 3000 dans le conteneur).
- `BINGO_GRID_SIZE` : taille N de la grille N×N, 5 par défaut (bornée entre 2 et 10). Il faut au moins N×N citations non shiny (N×N − 1 si N est impair, la case centrale étant libre), sinon le serveur s'arrête au démarrage.
- `BINGO_SHINY_RATE` : probabilité qu'une case soit une citation rare, 0.05 par défaut.
- `BINGO_RESET_PASSWORD` : mot de passe de la page `/reset` (remise à zéro de toute la partie). Vide par défaut : remise à zéro désactivée.

## Production derrière Traefik (`compose.prod.yml`)

- Variables dans `.env.production.local` (ignoré par git et par Docker), modèle versionné sans secret `.env.production.dist`. Lu seulement par `compose.prod.yml` (`--env-file`) : le `.env` du dev n'y entre pas. `HOST_NAME` (domaine, sans `https://`, obligatoire : le compose refuse de démarrer sans), `TRAEFIK_ENTRYPOINT` (`websecure` par défaut), `TRAEFIK_CERTRESOLVER` (nom du résolveur Let's Encrypt du Traefik du serveur ; vide = résolveur global), `BINGO_GRID_SIZE`, `BINGO_SHINY_RATE`, `BINGO_RESET_PASSWORD`. **Toute nouvelle variable de production s'ajoute au modèle, avec un commentaire.**
- Labels Traefik calqués sur `../secret-santa/secret-santa-front/compose.prod.yml` : routeur et service `bingod`, règle `Host(…)` sur `HOST_NAME`, `tls=true` et `tls.certresolver=${TRAEFIK_CERTRESOLVER}` : vide, on compte sur un résolveur global du Traefik du serveur (comme secret-santa) ; sans résolveur global, Traefik sert son certificat auto-signé `TRAEFIK DEFAULT CERT` et le navigateur refuse le site (cas de `bingod.cloud`), il faut alors renseigner la variable, port 3000 du conteneur, réseau Docker externe `web` (doit exister sur le serveur). Le WebSocket `/ws` passe par le même routeur, sans réglage.
- Même `Dockerfile` et même `server/quotes.json` (monté en lecture seule) que le dev ; journaux Docker limités à 5 × 10 Mo.

## Structure

```
Dockerfile           build Vite puis image Node de production
docker-compose.yml   dev : conteneur bingo, port ${PORT:-8080}:3000, monte server/quotes.json
compose.prod.yml     prod : conteneur bingo-prod derrière Traefik (labels, réseau web)
Makefile
.env.example         variables du dev (→ .env)
.env.production.dist variables de la prod (→ .env.production.local, non versionné)
index.html           point d'entrée Vite (+ script qui pose le thème)
vite.config.js
package.json, package-lock.json
src/
  main.jsx
  App.jsx            tout le front (formulaire, grille, participants, animation)
  styles.css
server/
  index.js           API, WebSocket, tirage des grilles
  quotes.example.json  exemple de liste (versionné, à tenir à jour si le format change)
  quotes.json        ← la liste des citations à éditer (non versionnée, dans .gitignore)
```

## Fonctionnement

- **Citations** (`server/quotes.json`, hors de git : chacun garde sa liste ; `server/quotes.example.json` sert de modèle) : `{ "quotes": [{ "text", "type", "shiny"? }] }`. Types **libres** : le serveur en fait la liste dans l'ordre de première apparition (`TYPES`, renvoyé par `GET /api/config`) ; le front affiche le type avec une majuscule dans la légende et donne au n-ième type la classe `.tone-<n % 6>` (6 couleurs `--t` / `--edge` dans `src/styles.css`, `TONES` dans `src/App.jsx`). Au-delà de 6 types, les couleurs se répètent. Une citation sans `type` est grise (`.tone-none`) et n'apparaît pas dans la légende. `shiny: true` → citation rare, tirée avec la probabilité `BINGO_SHINY_RATE`.
- **Case libre** : si N est impair, la case centrale est `{ free: true }` (sans citation), cochée dès le départ et après une réinitialisation ; le serveur refuse de la décocher. Elle compte dans la progression (1/25 à l'arrivée).
- **API** : `GET /api/config` (taille de grille et liste des types), `POST /api/join` (`{ name }`, 24 caractères max → grille), `GET /api/players/:id`, `POST /api/players/:id/toggle` (`{ index }` → cocher/décocher, détection du bingo : ligne, colonne ou diagonale), `POST /api/players/:id/reset` (décoche toute la grille sauf la case libre, bouton « Réinitialiser ma grille »), `DELETE /api/players/:id` (retire le joueur et sa grille, bouton « Retirer ma grille » puis confirmation en ligne « Retirer », retour au formulaire). `POST /api/reset` (`{ password }` comparé à `BINGO_RESET_PASSWORD` → `{ removed }` ; 403 si la variable est vide, 401 après 800 ms si le mot de passe est faux). Un 404 sur une action (grille retirée depuis un autre onglet, serveur redémarré) renvoie au formulaire.
- **Remise à zéro (`/reset`)** : page à part (`ResetPage`, `src/App.jsx`, choisie d'après `window.location.pathname`, le serveur sert `index.html` sur toute route) qui demande le mot de passe. Le serveur vide la liste des joueurs, diffuse `{ type: 'reset' }` puis la liste vide ; chaque onglet qui avait une grille oublie son identifiant et revient au formulaire avec le message « La partie a été remise à zéro… ». Aucun lien vers `/reset` dans l'interface.
- **WebSocket `/ws`** : diffuse `{ type: 'participants', participants: [{ id, name, marked, bingo }] }` à chaque changement (et `{ type: 'reset' }` lors d'une remise à zéro) ; le front se reconnecte tout seul.
- **Bingo des autres** : le front compare chaque liste reçue à la précédente (`useBingoToasts`, `src/App.jsx`) ; un autre joueur qui passe en bingo déclenche une notification en bas au centre (prénom à gauche, « BINGO !!! » à droite) qui surgit du bas avec des confettis projetés au-dessus ; elle part au bout de 5 s ou au clic, 3 au plus. La première liste reçue sert de référence : pas de notification pour les bingos déjà faits au chargement, ni pour son propre bingo. Dans la liste, un joueur en bingo (`li.is-bingo`) a un fond orangé et tremble légèrement toutes les `--shake-every` (4 s, `src/styles.css`).
- **État** : les joueurs vivent en mémoire dans le serveur. Le navigateur ne garde que l'identifiant du joueur dans `localStorage` (`bingo-player`) pour reprendre sa grille au rechargement ; un identifiant inconnu (serveur redémarré) renvoie au formulaire.
- **Thème clair/sombre** : bouton soleil/lune (en haut à droite de l'accueil, à côté du compteur de cases en partie). Le choix est gardé dans `localStorage` (`bingo-theme` : `light` ou `dark`) ; sans choix, on suit le thème du système. Un script dans `index.html` pose `data-theme` sur `<html>` avant le premier affichage (pas de flash) ; les couleurs sombres sont sous `:root[data-theme="dark"]` (`src/styles.css`). Changer la forme de ce qui est stocké dans `localStorage` impose de changer la clé.
- Le skeleton de grille s'affiche au moins 700 ms (`MIN_SKELETON_MS`) pendant la génération.

## Style

- Textes de l'interface en **français**. Commentaires du code en français, comme l'existant.
- Pas de nouvelle dépendance npm sans demande explicite.
- Ni nom ni logo Quizzbox sur le site ; seulement un rappel discret de leur orange (`--ember`).

## Git et pull requests

- **Branche principale : `develop`** (branche par défaut du dépôt GitHub) : les PR partent de `develop` et y reviennent.
- **On travaille en PR** : jamais de commit direct sur `develop`.
- Pour chaque dev : partir de `develop` à jour, créer une branche `<type>/<slug>` avec `type` parmi `feature`, `fix`, `doc`, `refactor`, `chore`, `release` (ex. `feature/grid-size-choice`, `fix/csv-semicolon`, `doc/claude-md`) ; slug court, en anglais, en kebab-case.
- **Messages de commit** : shortcode [gitmoji](https://gitmoji.dev) + nom de la feature **en anglais**, ex. `:sparkles: Add grid size choice`, `:bug: Fix semicolon CSV parsing`, `:truck: Rename site directory to public`, `:memo: Add CLAUDE.md`.
- Claude peut **committer après chaque dev sans demander**, pousser la branche et **ouvrir la PR directement** (`gh pr create --base develop`). Titre de la PR au même format que les commits.
- Claude ne pousse jamais sur `develop` (ni sur `main`) et ne fusionne jamais une PR de sa propre initiative. Même quand l'utilisateur demande de fusionner, Claude **pose la question avant chaque fusion** (quelle PR, quelle méthode). Méthode habituelle : **squash and merge**.
- Seule exception : le skill `/tests-valides [n]` (`.claude/skills/tests-valides/`). Le lancer vaut réponse : la PR visée, en squash, si toutes les cases de son plan de test sont cochées. Le skill enchaîne la fusion, la suppression de la branche (distante et locale) et la remise à jour de `develop` en local.
- Mettre à jour `README.md` et ce fichier dans la même PR quand une commande, la structure ou le format de `quotes.json` change.

### Corps de la PR

En français, sur le modèle de `../secret-santa` :

1. Liste courte des changements (ce que fait la PR, fichiers ou fonctions clés).
2. `## Vérifié` : ce que Claude a réellement vérifié (commande lancée, page ouverte, résultat), sans rien affirmer qui n'a pas été fait.
3. `## Plan de test` : **les tests manuels que l'utilisateur fera dans l'application**, dès que le dev change quelque chose de visible ou d'utilisable (page, `quotes.json`, `.env`, commande `make`, Docker). Une PR qui ne touche que de la doc peut s'en passer : l'écrire alors (« Pas de test manuel : documentation seulement »).
   - Une case à cocher (`- [ ]`) par test, avec l'**action précise** (URL, commande, citation à ajouter dans `quotes.json`, clic) et le **résultat attendu** (texte affiché, couleur, état de la grille, sortie de la commande).
   - Groupé par thème : préparation (`git switch <branche>`, `make up` ou `make restart`, données à mettre dans `quotes.json` ou `.env`), puis chaque parcours touché, cas d'erreur et limites (pas assez de citations, serveur redémarré, joueur déjà enregistré dans `localStorage`, plusieurs onglets ou navigateurs pour le temps réel), mobile (390 px) et ordinateur (1440 px) quand l'affichage change.
   - Claude ne coche jamais les cases : c'est l'utilisateur qui teste et qui signale un test raté en commentaire de la PR.
   - Si la PR évolue (nouveau commit), Claude met le plan à jour dans le corps de la PR (`gh pr edit <n> --body-file …`).
4. La ligne `🤖 Generated with [Claude Code](https://claude.com/claude-code)` à la fin.

En fin de dev, le message de Claude se termine par le lien de la PR qui porte le plan de test.
