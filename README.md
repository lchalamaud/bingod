# Bingo des citations

Bingo multijoueur : on saisit son prénom, on reçoit une grille tirée côté serveur, on voit les participants en direct, et une animation plein écran salue chaque bingo. Quand un autre joueur fait bingo, une notification festive surgit du bas de l'écran (son prénom, « BINGO !!! » et des confettis), et son nom tremble régulièrement dans la liste des participants. Quand la grille est de taille impaire, la case centrale est libre et toujours cochée. Sous la grille, « Réinitialiser ma grille » remet les coches à zéro et « Retirer ma grille » quitte la partie (après confirmation). Un bouton soleil/lune bascule entre thème clair et sombre (par défaut, celui du système ; le choix est mémorisé dans le navigateur).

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

## Configuration (`.env`)

- `PORT` : port de la machine hôte, 8080 par défaut.
- `BINGO_GRID_SIZE` : taille de la grille, 5 par défaut (5×5). Il faut au moins N×N citations non shiny (N×N − 1 si N est impair : la case centrale est libre).
- `BINGO_SHINY_RATE` : probabilité qu'une case soit une citation rare (0.05 par défaut).

## Citations

`server/quotes.json` (non versionné) : `text`, `type` (texte libre, ex. `classique`, `action` : chaque type reçoit sa couleur et sa ligne dans la légende, dans l'ordre où il apparaît ; 6 couleurs, qui se répètent au-delà) et `shiny: true` pour les citations rares. `server/quotes.example.json` (versionné) montre comment le remplir ; `make up` (ou `make quotes`) le copie en `server/quotes.json` si ce dernier manque.

## Structure

```
Dockerfile           build Vite puis image Node de production
docker-compose.yml
Makefile
.env.example
index.html, vite.config.js, package.json
src/                 front React (App.jsx, styles.css)
server/
  index.js           API + WebSocket
  quotes.example.json  exemple de liste (versionné)
  quotes.json        ← la liste à éditer (non versionnée, copiée de l'exemple)
```
