# Gestion Panneaux Pro — démarrage et stabilisation

Cette version conserve les pages, les couleurs, la PWA et les fonctionnalités de l’application d’origine. Elle ajoute une base de rôles centralisée et renforce l’accès aux API ainsi que les modifications de réservations. Le ZIP de livraison est standardisé sur npm et `package-lock.json`; l’ancienne archive ZIP imbriquée et l’ancien verrou pnpm ne sont pas recopiés dans la distribution.

## Démarrer depuis le terminal du projet

Utilisez Node.js 20.9 ou plus récent et npm. Le paquet verrouille Next.js sur la ligne de maintenance 15.5, avec la version corrigée `15.5.29`.

Depuis le dossier racine de l’application :

```bash
npm ci
cp .env.example .env
```

Renseignez ensuite `.env` avec les paramètres MySQL de **votre base existante**. Le projet utilise `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD` et `MYSQL_DATABASE` pour les accès MySQL. `DATABASE_URL` est lu par Prisma lors de la génération du client.

Générez `JWT_SECRET` localement (par exemple avec `openssl rand -base64 48`) et gardez sa valeur uniquement dans `.env` ou dans le gestionnaire de secrets de votre hébergeur. Ne la publiez pas et ne la collez pas dans une conversation.

Pour lancer en développement :

```bash
npm run dev
```

Pour construire et lancer en mode production :

```bash
npm run build
npm start
```

L’application sera disponible sur `http://localhost:3000`.

## Rôles et périmètres

La matrice centralisée se trouve dans `src/lib/userRoles.ts` et `src/lib/permissions.ts`.

- **Commercial** : consulter/créer des réservations et modifier uniquement les siennes.
- **Chef commercial** : superviser son équipe, modifier les réservations de son équipe et les valider.
- **Comptable** : consulter les espaces comptables et valider les factures selon les règles existantes.
- **Admin / Admin système** : accès aux espaces d’administration selon le profil.
- **DG / PDG** : accès de direction aux espaces commerciaux et aux réservations.
- **Superviseur / Caissier** : périmètres opérationnels conservés.

Les routes `/api/panneaux` ne sont plus publiques : l’utilisateur doit être connecté. Les API d’administration, de comptabilité, de supervision et de gestion commerciale vérifient le rôle côté serveur en plus de la navigation.

## Modifications des réservations

Les modifications de dates vérifient le format et l’ordre des dates, bloquent les chevauchements sur la même face, respectent le verrouillage des réservations actives et limitent les commerciaux à leurs propres réservations. Le chef commercial est limité à ses commerciaux rattachés dans `user.id_manager`. Les dates sont synchronisées avec les lignes de réservation et les lignes de facture existantes. La facture créée lors d’une prolongation utilise le type ENUM `facture` déjà prévu par la base.

## Base de données

**Aucune modification du schéma, aucune migration et aucune commande `db push` ne sont incluses.** Les commandes de démarrage n’effacent ni ne recréent la base. Utilisez uniquement la base existante de l’application.

La vérification `npm run check:all` exécute TypeScript puis `scripts/test-enums.js`, qui effectue une lecture de contrôle des ENUMs MySQL. Elle nécessite une base accessible; elle ne modifie pas les données.

## Sessions

Les sessions doivent être signées avec `JWT_SECRET`. Les anciens jetons générés avec les secrets de secours codés en dur ne sont plus acceptés : après la configuration de `JWT_SECRET`, reconnectez les utilisateurs pour créer de nouvelles sessions.

Le nettoyage manuel utilise les droits du compte connecté. Le script serveur `src/scripts/clean-reservations.js` nécessite en plus un `CLEANUP_API_TOKEN` fort configuré dans l’environnement; aucun jeton de nettoyage n’est inclus dans le code ou dans le navigateur.
