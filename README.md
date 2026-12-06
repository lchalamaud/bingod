# Bingo des citations

Petit site statique (nginx) : une grille de bingo tirée au hasard depuis `site/data/citations.csv`.

## Lancer

```sh
make up      # docker, http://localhost:9000
make serve   # sans docker (python3)
make         # liste des commandes
```

Port différent : `make up PORT=8080`.

## Structure

```
docker-compose.yml   nginx:alpine, sert ./site en lecture seule
Makefile
site/
  index.html
  css/style.css
  js/bingo.js
  data/citations.csv   ← la liste à éditer
```

## Le CSV

Colonnes : `citation,type,rare`

- `type` : libre (`citation`, `événement`, `action`…) ; chaque type a sa couleur
  (fixée dans `TYPE_HUES` de `js/bingo.js`, sinon calculée automatiquement).
- `rare` : `oui` / `x` / `1`… → case « shiny » ✨.
- Séparateur `,` ou `;` détecté automatiquement.

Le CSV est relu à chaque « Nouvelle grille », pas besoin de redémarrer le conteneur.
La grille en cours est gardée dans le navigateur (localStorage).
