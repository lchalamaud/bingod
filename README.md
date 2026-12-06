# Bingo des citations

Bingo multijoueur : on saisit son prénom, on reçoit une grille tirée côté serveur, on voit les participants en direct, et une animation plein écran salue chaque bingo. Quand un autre joueur fait bingo, une notification festive surgit du bas de l'écran (son prénom, « BINGO !!! » et des confettis), et son nom tremble régulièrement dans la liste des participants. Quand la grille est de taille impaire, la case centrale est libre et toujours cochée. Sous la grille, « Réinitialiser ma grille » remet les coches à zéro et « Retirer ma grille » quitte la partie (après confirmation). Un bouton soleil/lune bascule entre thème clair et sombre (par défaut, celui du système ; le choix est mémorisé dans le navigateur).

La page `/reset` (sans lien dans l'interface) remet toute la partie à zéro après saisie du mot de passe `BINGO_RESET_PASSWORD` : toutes les grilles sont supprimées et chaque joueur revient au formulaire pour ressaisir son prénom.

React + Vite pour le front, Node (Express + WebSocket) pour le serveur, le tout dans Docker.

## Lancer

```sh
cp .env.example .env   # facultatif : port, taille de grille, taux de shiny
make up                # build + démarrage, http://localhost:8080
                       # (crée server/quotes.json depuis l'exemple s'il manque)
make                   # liste des commandes
```

Port différent : `make up PORT=9000` (ou `PORT=` dans `.env`).

Après une modification de `src/` ou `server/index.js` : `make up` (reconstruit l'image).
Après une modification de `server/quotes.json` ou de `.env` : `make restart`.
L'état des joueurs est gardé en mémoire : tout redémarrage remet la partie à zéro.

## Production (derrière Traefik)

Sur le serveur, à côté d'un Traefik qui écoute le réseau Docker `web` :

```sh
make prod-env      # crée .env.production.local : renseigner HOST_NAME (domaine)
                   # et TRAEFIK_CERTRESOLVER (résolveur Let's Encrypt de Traefik)
make prod-up       # build + démarrage du conteneur bingo-prod, servi en https://HOST_NAME
```

Aucun port n'est publié : Traefik sert les pages, l'API et le WebSocket. `make prod-restart` après une modification de `server/quotes.json` ou de `.env.production.local`, `make prod-logs` pour les journaux, `make prod-down` pour arrêter. Le dev (`make up`) et la prod sont deux projets Docker distincts : arrêter l'un ne touche pas l'autre.

## Configuration (`.env`)

- `PORT` : port de la machine hôte, 8080 par défaut.
- `BINGO_GRID_SIZE` : taille de la grille, 5 par défaut (5×5). Il faut au moins N×N citations non shiny (N×N − 1 si N est impair : la case centrale est libre).
- `BINGO_SHINY_RATE` : probabilité qu'une case soit une citation rare (0.05 par défaut).
- `BINGO_RESET_PASSWORD` : mot de passe de la page `/reset` (remise à zéro de toute la partie). Vide par défaut : la page refuse toute remise à zéro. En prod, dans `.env.production.local`.

## Citations

`server/quotes.json` (non versionné) : `text`, `type` (texte libre, ex. `classique`, `action` : chaque type reçoit sa couleur et sa ligne dans la légende, dans l'ordre où il apparaît ; 6 couleurs, qui se répètent au-delà) et `shiny: true` pour les citations rares. `server/quotes.example.json` (versionné) montre comment le remplir ; `make up` (ou `make quotes`) le copie en `server/quotes.json` si ce dernier manque.

## Structure

```
Dockerfile           build Vite puis image Node de production
docker-compose.yml   dev (port publié)
compose.prod.yml     prod derrière Traefik
Makefile
.env.example         variables du dev (→ .env)
.env.production.dist variables de la prod (→ .env.production.local)
index.html, vite.config.js, package.json
src/                 front React (App.jsx, styles.css)
server/
  index.js           API + WebSocket
  quotes.example.json  exemple de liste (versionné)
  quotes.json        ← la liste à éditer (non versionnée, copiée de l'exemple)
```
