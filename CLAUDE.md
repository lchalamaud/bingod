# Bingo des citations

Petit site statique : une grille de bingo tirée au hasard depuis un CSV de citations, servie par nginx dans Docker. Voir aussi `README.md` (à tenir à jour avec ce fichier).

## Stack

- **HTML + CSS + JavaScript vanilla**, sans framework, sans dépendance, sans étape de build : les fichiers de `public/` sont servis tels quels.
- **nginx:alpine** (`docker-compose.yml`, conteneur `bingo`), qui monte `./public` en lecture seule.
- **Docker seulement** : on ne sert pas le site en dehors de Docker (pas de `python -m http.server`, pas de `make serve`, retiré exprès).

## Commandes

Tout passe par le `Makefile` ; `make` seul affiche l'aide.

- `make up` (port 9000 par défaut ; `make up PORT=8080`), `make down`, `make restart`
- `make logs`, `make ps`, `make sh` (shell dans le conteneur nginx), `make open` (navigateur, `explorer.exe` sous WSL)
- Une modification de `public/` est visible tout de suite (volume monté) : pas besoin de redémarrer. Une modification de `docker-compose.yml` demande `make restart`.

Le `Makefile` reprend l'interface de `../secret-santa/secret-santa-back/Makefile` : sections `## —— <emoji> Titre ——…`, cible `help` identique (grep/awk/sed, sections en jaune, cibles en vert), descriptions `## …` **en anglais**, variables regroupées (Variables, Containers, Executables), commandes silencieuses (`@`). Toute nouvelle cible suit ce modèle, est ajoutée à `.PHONY` et documentée ici.

## Structure

```
docker-compose.yml   nginx:alpine, sert ./public en lecture seule
Makefile
public/              racine servie par nginx (nom choisi : pas de build, donc pas `src/`)
  index.html
  css/style.css
  js/bingo.js
  data/citations.csv   ← la liste à éditer (doit rester dans public/ : lue en HTTP par fetch)
```

## Fonctionnement (`public/js/bingo.js`)

- `fetchItems()` lit `data/citations.csv` (`cache: 'no-store'`) à chaque « Nouvelle grille » ; `parseCSV()` détecte le séparateur `,` ou `;`.
- Colonnes : `citation,type,rare`. `type` est libre ; sa couleur vient de `TYPE_HUES` (teinte 0–360) ou est calculée depuis le nom (`hueFor()`). `rare` vrai (`TRUE_VALUES` : `oui`, `x`, `1`…) → case « shiny ».
- `newGrid()` prend la plus grande taille possible parmi 5, 4, 3 ; taille impaire → case `LIBRE` cochée au centre. Moins de 8 lignes → erreur.
- La grille en cours est gardée dans `localStorage` (`STORAGE_KEY`). **Changer la forme de l'état sauvegardé impose d'incrémenter la version de `STORAGE_KEY`** (`bingo-citations-v2` → `v3`), sinon les grilles déjà sauvegardées casseront le rendu.
- Si `fetch` échoue (fichier ouvert en `file://`), un sélecteur de fichier permet de charger le CSV à la main.

## Style

- Textes de l'interface en **français**. Commentaires du code en français, comme l'existant.
- Rester simple : pas de bibliothèque ni d'outil de build sans demande explicite.

## Git et pull requests

- **On travaille en PR** : jamais de commit direct sur `main`.
- Pour chaque dev : partir de `main` à jour, créer une branche `<type>/<slug>` avec `type` parmi `feature`, `fix`, `doc`, `refactor`, `chore`, `release` (ex. `feature/grid-size-choice`, `fix/csv-semicolon`, `doc/claude-md`) ; slug court, en anglais, en kebab-case.
- **Messages de commit** : shortcode [gitmoji](https://gitmoji.dev) + nom de la feature **en anglais**, ex. `:sparkles: Add grid size choice`, `:bug: Fix semicolon CSV parsing`, `:truck: Rename site directory to public`, `:memo: Add CLAUDE.md`.
- Claude peut **committer après chaque dev sans demander**, pousser la branche et **ouvrir la PR directement** (`gh pr create --base main`). Titre de la PR au même format que les commits.
- Claude ne pousse jamais sur `main` et ne fusionne jamais une PR de sa propre initiative. Même quand l'utilisateur demande de fusionner, Claude **pose la question avant chaque fusion** (quelle PR, quelle méthode). Méthode habituelle : **squash and merge**.
- Seule exception : le skill `/tests-valides [n]` (`.claude/skills/tests-valides/`). Le lancer vaut réponse : la PR visée, en squash, si toutes les cases de son plan de test sont cochées. Le skill enchaîne la fusion, la suppression de la branche (distante et locale) et la remise à jour de `main` en local.
- Mettre à jour `README.md` et ce fichier dans la même PR quand une commande, la structure ou le format du CSV change.

### Corps de la PR

En français, sur le modèle de `../secret-santa` :

1. Liste courte des changements (ce que fait la PR, fichiers ou fonctions clés).
2. `## Vérifié` : ce que Claude a réellement vérifié (commande lancée, page ouverte, résultat), sans rien affirmer qui n'a pas été fait.
3. `## Plan de test` : **les tests manuels que l'utilisateur fera dans l'application**, dès que le dev change quelque chose de visible ou d'utilisable (page, CSV, commande `make`, Docker). Une PR qui ne touche que de la doc peut s'en passer : l'écrire alors (« Pas de test manuel : documentation seulement »).
   - Une case à cocher (`- [ ]`) par test, avec l'**action précise** (URL, commande, ligne de CSV à ajouter, clic) et le **résultat attendu** (texte affiché, couleur, état de la grille, sortie de la commande).
   - Groupé par thème : préparation (`git switch <branche>`, `make up` ou `make restart`, données à mettre dans le CSV), puis chaque parcours touché, cas d'erreur et limites (CSV trop court, séparateur `;`, grille déjà sauvegardée dans `localStorage`), mobile (390 px) et ordinateur (1440 px) quand l'affichage change.
   - Claude ne coche jamais les cases : c'est l'utilisateur qui teste et qui signale un test raté en commentaire de la PR.
   - Si la PR évolue (nouveau commit), Claude met le plan à jour dans le corps de la PR (`gh pr edit <n> --body-file …`).
4. La ligne `🤖 Generated with [Claude Code](https://claude.com/claude-code)` à la fin.

En fin de dev, le message de Claude se termine par le lien de la PR qui porte le plan de test.
