---
name: tests-valides
description: Clôture d'une PR après la phase de test manuel. Vérifie que toutes les cases du plan de test de la PR sont cochées, la fusionne (squash and merge), supprime la branche, puis remet le dépôt local sur develop à jour.
argument-hint: "[#12 …] [consignes : autre méthode de fusion, garder la branche…]"
disable-model-invocation: true
---

# Tests validés : fusionner et clôturer une PR

L'utilisateur déclare la phase de test validée. Arguments : `$ARGUMENTS`

Toutes les commandes partent de `/var/www/bingod`. Un seul dépôt : `lchalamaud/bingod`, branche principale `develop`. Messages en français.

**Lancer ce skill vaut demande de fusion et réponse à la question « quelle PR, quelle méthode »** : la ou les PR visées, en squash and merge. Ne pas reposer la question, sauf si une étape ci-dessous dit de s'arrêter ou de demander. Les consignes données dans les arguments ou le message (autre méthode, branche à garder…) l'emportent sur ce qui suit.

## 1. Identifier la PR

- Numéro(s) pris dans les arguments (`12`, `#12`, lien `…/pull/12`).
- Sinon, la PR ouverte de la branche courante : `gh pr view --json number,title,state,headRefName`. Si la branche courante est `develop` ou n'a pas de PR ouverte, lister les PR ouvertes (`gh pr list --state open`) et demander.
- Lire la PR : `gh pr view <n> --json number,title,state,body,headRefName,headRefOid,baseRefName,isDraft,comments,reviews`.
- Plusieurs PR : traiter chacune en entier, l'une après l'autre. Une PR qui ne passe pas l'étape 2 ou 3 est laissée de côté et signalée, les autres continuent.

## 2. Vérifier le plan de test (arrêt si incomplet)

Dans le corps de la PR :

- la section `## Plan de test` doit exister. Elle contient au moins une case, **ou** dit explicitement qu'il n'y a pas de test manuel (PR de documentation seulement) ;
- **aucune case `- [ ]` ne doit rester**, dans tout le corps (cocher = `- [x]` ou `- [X]`).

S'il manque des coches : **s'arrêter là**, sans rien fusionner. Lister les tests manquants (leur intertitre `###` et le texte de la case, raccourci) et le lien vers la PR. Ne jamais cocher une case à la place de l'utilisateur.

Lire aussi les commentaires et les reviews de la PR : si l'un d'eux signale un test raté et qu'aucune réponse ni aucun commit plus récent ne montre qu'il est corrigé, s'arrêter et demander.

## 3. Tout contrôler avant de fusionner

```sh
gh pr view <n> --json mergeable,mergeStateStatus
```

Au moindre problème, s'arrêter sans rien fusionner et le signaler :

- PR ouverte, base `develop`, pas en brouillon ; `mergeable` vaut `MERGEABLE` (si `UNKNOWN`, relancer la commande après quelques secondes) ;
- si la branche existe en local : sa tête vaut `headRefOid` (rien de non poussé, rien de plus récent sur GitHub ; `git fetch` d'abord) ;
- pas de modification non commitée sur un fichier suivi (`git status --short --untracked-files=no` ; les fichiers non suivis ne gênent pas). Sinon, montrer le diff et demander avec `AskUserQuestion` : **la garder** telle quelle, **la committer à part** après la clôture, ou **l'abandonner** (`git restore <fichier>`). Ne jamais l'inclure dans la PR. Le choix s'applique aux étapes 5 et 6.

## 4. Fusionner

```sh
gh pr merge <n> --squash --subject "<titre de la PR> (#<n>)"
```

- Toujours passer `--subject` : le dépôt est réglé sur `COMMIT_OR_PR_TITLE`, donc une PR d'un seul commit prendrait sinon le titre du commit au lieu de celui de la PR. Le titre reste au format de `CLAUDE.md` (gitmoji + anglais) ; ne pas le changer.
- Sans `--delete-branch` (cette option supprime aussi la branche locale sans le contrôle de l'étape 5).
- Vérifier ensuite `gh pr view <n> --json state,mergeCommit` (`MERGED`). Si la fusion échoue, s'arrêter et dire précisément ce qui est fusionné et ce qui ne l'est pas.
- Branche distante : « Automatically delete head branches » n'est pas activé sur le dépôt. Si elle existe encore (`git ls-remote --heads origin <branche>`), la supprimer : `git push origin --delete <branche>`.

## 5. Remettre le dépôt local à jour

```sh
git fetch --prune
git switch develop
git pull --ff-only
```

- Une modification gardée ou à committer à part (étape 3) qui bloque le `switch` (« would be overwritten ») : `git stash push -m "<description>" -- <fichiers>`, puis `switch` et `pull`, puis `git stash pop`. Si le `pop` entre en conflit, s'arrêter et le signaler : la modification reste dans le stash, ne jamais la jeter.
- **`develop` local en avance sur `origin/develop`** (le `pull --ff-only` refuse) : regarder `git log --oneline origin/develop..develop`. Si **chacun** de ces commits est un ancêtre de la tête fusionnée (`git merge-base --is-ancestor <commit> <headRefOid>`), ils sont déjà dans le squash : `git reset --hard origin/develop` (seulement s'il n'y a aucune modification non commitée sur un fichier suivi). Sinon, ne rien forcer : lister les commits qui ne sont pas dans la PR et demander.
- Puis supprimer la branche locale de la PR. La fusion squash empêche `git branch -d` de la reconnaître comme fusionnée. N'utiliser `git branch -D <branche>` que si sa tête vaut le `headRefOid` de la PR fusionnée. Sinon, la garder et le signaler.
- Finir par `git status -sb` : sur `develop`, à jour avec `origin/develop`. Un état en retard ou divergent se signale, il ne se force jamais (pas de `push --force`).

## 6. Modification à committer à part

Seulement si l'utilisateur l'a choisi à l'étape 3, une fois la PR fusionnée : une branche `<type>/<slug>` créée depuis `develop` à jour (format de `CLAUDE.md`), un commit au format de `CLAUDE.md`, le push, puis une PR vers `develop` avec son corps (`## Vérifié`, `## Plan de test`). **Ne pas la fusionner** : la demande de fusion du skill ne couvre que les PR visées. Donner son lien dans le message final.

## 7. Message final

Quelques lignes, sans détail inutile :

- PR fusionnée(s), avec le lien et le commit de squash sur `develop` ;
- branches supprimées (distante, locale) ;
- tout ce qui a été laissé de côté ou qui reste à faire (branche locale gardée, PR non fusionnée et pourquoi, stash à reprendre…).
