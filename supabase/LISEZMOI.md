# Mise en service de la base de données YLTA (Supabase)

Comptez une quinzaine de minutes. Il faut seulement un navigateur et un compte email.

## 1. Créer le projet

1. Allez sur <https://supabase.com>, puis **Start your project**. Créez un compte, gratuit.
2. Cliquez sur **New project** :
   - **Name** : `ylta`
   - **Database Password** : générez-en un et **conservez-le** dans un endroit sûr
   - **Region** : `West EU (Paris)` ou `Frankfurt`, les plus proches de l'Afrique de l'Ouest
3. Attendez environ 2 minutes que le projet soit prêt.

## 2. Créer les tables et les règles de sécurité

1. Dans le menu de gauche, ouvrez **SQL Editor**, puis **New query**.
2. Copiez **tout** le contenu du fichier `supabase/schema.sql`, collez-le, puis cliquez sur **Run**.
3. Le message `Success. No rows returned` doit s'afficher.

Cette étape crée :

- les tables `evenements`, `adhesions`, `messages` et `admins` ;
- les espaces de stockage `evenements` (images publiques) et `cvs` (CV privés) ;
- les règles de sécurité : le public peut seulement lire les événements publiés et envoyer des demandes, tout le reste est réservé à l'admin.

## 3. Créer le compte administrateur (compte partagé)

1. Menu **Authentication**, puis **Users**, puis **Add user**, puis **Create new user**.
2. Saisissez l'email et un mot de passe **long et unique** : 16 caractères minimum, jamais utilisé ailleurs. L'idéal est de le générer et de le garder dans un gestionnaire de mots de passe (Bitwarden, gratuit). Cochez **Auto Confirm User**.
3. Retournez dans **SQL Editor**, puis **New query**. Exécutez cette ligne en remplaçant l'email par celui du compte :

   ```sql
   insert into public.admins (email) values ('admin@ylta-africa.org');
   ```

## 4. Bloquer les inscriptions publiques (important)

Menu **Authentication**, puis **Sign In / Providers** :

- Désactivez **Allow new users to sign up**.

Ainsi, personne ne peut se créer de compte. Même si quelqu'un y parvenait, il n'aurait aucun accès : seuls les emails inscrits dans la table `admins` peuvent ouvrir le dashboard.

Toujours dans **Authentication** :

- **Sign In / Providers**, puis **Email** : mettez la longueur minimale des mots de passe à **16**.

## 5. Relier le site à la base

1. Menu **Project Settings**, puis **API** (ou **Data API**).
2. Copiez :
   - **Project URL**, par exemple `https://abcdefgh.supabase.co`
   - la clé **anon public**, une longue suite de caractères commençant par `eyJ...`
3. Ouvrez `js/db.js` et remplacez les deux valeurs :

   ```js
   const YLTA_SUPABASE = {
     url: 'https://abcdefgh.supabase.co',
     anonKey: 'eyJ...'
   };
   ```

> ⚠️ N'utilisez **jamais** la clé `service_role` dans le site : elle donne tous les droits.
> La clé `anon` peut être publique sans risque, car les règles de sécurité la limitent.

4. Publiez le site sur Vercel comme d'habitude.

## 6. Utilisation

- **Dashboard** : `https://votre-site/admin/`. Connectez-vous avec le compte de l'étape 3.
  - Chaque admin (un compte par personne, inscrit dans la table `admins`) se connecte avec son email et son mot de passe.
- **Activités** (onglet « Activités ») : pour chaque activité réalisée, saisissez un titre, un type, une date, un lieu et une description. Ajoutez une **image de couverture** et une **galerie de photos** (jusqu'à 30) ; un lien est facultatif.
  - Elle apparaît aussitôt sur la page **Activités**, sous le type choisi (Formations, Webinaires, Ateliers, Conférences, Visites d'entreprise, Réseautage), dans la rangée « Nos réalisations ».
  - Elle apparaît aussi sur la page **Actualités**.
  - Un clic sur l'activité ouvre sa fiche, avec la description et toutes les photos.
  - Le type « Événement » s'affiche seulement dans Actualités.
  - Les activités à venir portent un badge « À venir ».
  - Décochez **Publié** pour masquer une activité sans la supprimer.
- **Adhésions** : les demandes envoyées depuis la page **Rejoindre YLTA** (`adhesion.html`). Vous pouvez :
  - filtrer par état, par pays, ou faire une recherche ;
  - ouvrir une fiche, puis consulter le CV, appeler ou écrire sur WhatsApp ;
  - changer l'état (Nouvelle, Entretien, Acceptée, Refusée) et ajouter des notes internes ;
  - exporter la liste en fichier CSV, lisible dans Excel.
- **Messages** : les messages du formulaire de **Contact**.

## Limites de l'offre gratuite Supabase

- 500 Mo de base de données et 1 Go de fichiers : largement suffisant pour des milliers de demandes avec CV.
- Un projet gratuit **se met en pause après 7 jours sans aucune activité**. Le réveil automatique ci-dessous l'en empêche. Si le projet est quand même en pause, il se réactive en un clic depuis supabase.com : aucune donnée n'est perdue.
- **Aucune sauvegarde automatique** n'est faite par Supabase sur l'offre gratuite : utilisez le bouton de sauvegarde ci-dessous.

## Réveil automatique (GitHub Actions)

Le fichier `.github/workflows/supabase-reveil.yml` interroge la base une fois par jour (vers 6 h 17 UTC). Le projet ne reste donc jamais 7 jours sans activité.

- Rien à configurer : l'URL et la clé sont lues dans `js/db.js`. Le réveil démarre dès que ce fichier est envoyé sur GitHub.
- Vérification : sur GitHub, onglet **Actions**, puis **Réveil Supabase**. Le bouton **Run workflow** le lance à la main. Une coche verte signifie « Base active ».
- GitHub **désactive les tâches planifiées après 60 jours sans aucun commit** sur le dépôt. GitHub envoie alors un e-mail. Il suffit de cliquer sur **Enable workflow** dans l'onglet Actions.

## Sauvegarde des données

Dans le dashboard, sur la **Vue d'ensemble**, le bouton **⬇ Sauvegarde complète** télécharge un fichier `ylta-sauvegarde-AAAA-MM-JJ.json`. Ce fichier contient toutes les activités, toutes les demandes d'adhésion et tous les messages.

- Faites-en une **au moins une fois par mois**. Le bouton passe en orange quand la dernière sauvegarde, faite depuis cet ordinateur, date de plus de 30 jours.
- Rangez le fichier en lieu sûr, par exemple dans Google Drive.
- Les photos et les CV ne sont pas dans ce fichier : ils restent dans Supabase Storage. Le fichier garde leurs liens (`image_url`, `galerie`, `cv_path`).

## Sécurité : ce qui est en place

**Dashboard**
- Accès réservé aux comptes inscrits dans la table `admins`.
- Après 5 essais ratés, la connexion est bloquée 5 minutes. Supabase limite aussi les tentatives de son côté.
- Déconnexion automatique après **30 minutes** sans activité.
- La session est oubliée dès que l'onglet est fermé : rien ne reste sur un ordinateur partagé.
- La page n'est pas indexée par Google.

**Base de données**
- Chaque table est protégée ligne par ligne (RLS). Le public peut seulement lire les activités publiées et envoyer un formulaire. Il ne peut jamais relire les demandes, les messages ni les CV.
- Toute action d'admin exige un compte inscrit dans `admins`. La vérification se fait dans la base, pas dans le navigateur.
- Le public ne peut remplir que les champs du formulaire. Il ne peut pas choisir l'état d'une demande, les notes ni la date.
- Les CV sont privés. Ils ne s'ouvrent que depuis le dashboard, par un lien valable 2 minutes.
- **Anti-spam** :
  - un champ piège invisible et un délai minimum bloquent les robots ;
  - côté base : 2 demandes max par email et par jour, 40 demandes, 60 messages et 40 CV max par heure.
- Les liens et images des activités doivent commencer par `https://`.
- **Journal** (table `journal`) : chaque création, modification ou suppression faite depuis le dashboard y est notée, avec la date et le compte. Une activité supprimée par erreur y garde une copie. Consultation : **Table Editor**, puis `journal`.

**Site**
- En-têtes de sécurité Vercel (`vercel.json`) :
  - seuls les scripts du site peuvent s'exécuter (protection contre l'injection de code) ;
  - le site ne peut pas être affiché dans une autre page (anti-hameçonnage) ;
  - HTTPS est imposé.
- La bibliothèque Supabase est hébergée dans le site (`js/vendor/`), en version figée : aucun script n'est chargé depuis un serveur extérieur.
- Tout texte venant de la base est neutralisé avant affichage (protection XSS).

### Vos règles à vous (indispensables)

1. Activez la **double authentification sur votre compte supabase.com** (Account, puis Security) et sur **GitHub** (Settings, puis Password and authentication). Ces comptes donnent tous les pouvoirs : ils doivent être mieux protégés que le dashboard.
2. Ne donnez **jamais** la clé `service_role` ni le mot de passe de la base, à personne. Ne les mettez nulle part dans le site.
3. Quand un membre quitte le bureau :
   - changez le mot de passe admin (Authentication, Users, le compte, puis **Reset password** / **Update user**) ;

## Mise à jour du schéma (sécurité renforcée)

Si `schema.sql` a été exécuté avant cette version, relancez-le **en entier** dans SQL Editor. Il n'efface aucune donnée.
