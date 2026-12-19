# Pulsar

Mon site perso de stats Spotify : ce que j'écoute en direct, et tout mon
historique d'écoute, par période, par année et par artiste. Next.js 16 (App
Router) + TypeScript, une seule identité Spotify (la tienne), pas de login
visiteur : le site est public en lecture seule.

## Comment ça marche

- **L'historique est à nous.** Chaque écoute est une ligne dans une petite base
  SQLite (voir section 5). Tous les classements et graphiques en sortent
  (`src/lib/listening.ts`), pas des « tops » de Spotify, dont la formule n'est
  pas publique. La table est gardée en mémoire et relue seulement quand elle change.
- Les jours et les heures sont ceux de Paris. Une écoute de moins de 30 s ne
  compte pas.
- **L'API Spotify ne sert qu'à deux choses** : le morceau en cours et le relevé
  des dernières écoutes. Si elle refuse, le reste du site marche quand même.
- `/api/now-playing` n'est pas caché par le navigateur, mais le serveur partage
  une même réponse entre tous les visiteurs (30 s, 60 s si rien ne joue). Le
  widget l'interroge toutes les 30 s, seulement quand l'onglet est visible.
- Après un refus (429), le serveur n'appelle plus cet endpoint le temps demandé
  (1 h au maximum).
- **Les pochettes** viennent de l'oEmbed public de Spotify, sans token ni quota,
  et sont retenues dans la base (`src/lib/covers.ts`).

## Prérequis

- Node.js 20+
- Un compte Spotify (le tien)
- Une app créée sur le [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)

## 1. Créer l'app Spotify

1. Va sur https://developer.spotify.com/dashboard → **Create app**.
2. Nom/description libres. **Redirect URI** : ajoute
   `http://127.0.0.1:3000/api/auth/callback` (dev) — tu ajouteras l'URL de
   prod plus tard, une fois déployé.
3. API utilisées : coche **Web API**.
4. Une fois créée, note le **Client ID** et le **Client Secret** (Settings).

## 2. Configurer les variables d'environnement

```bash
cp .env.local.example .env.local
```

Remplis `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, et génère un
`SPOTIFY_SETUP_KEY` (ex. `openssl rand -hex 32`) — c'est une clé maison qui
protège le flow d'auth pour que personne d'autre ne puisse le déclencher
sur le site public.

## 3. Installer et lancer en dev

```bash
npm install
npm run dev
```

## 4. Obtenir ton refresh token (une seule fois)

1. Ouvre `http://127.0.0.1:3000/api/auth/login?key=<ton SPOTIFY_SETUP_KEY>`
2. Connecte-toi et autorise l'app sur l'écran de consentement Spotify.
3. Tu es redirigé vers `/api/auth/callback`, qui affiche ton
   `refresh_token`. Colle-le dans `SPOTIFY_REFRESH_TOKEN` (`.env.local`, et
   plus tard dans les variables d'env de ton hébergeur).
4. Redémarre `npm run dev`. Le site affiche désormais tes vraies données.

Le token n'expire pas tant que tu ne révoques pas l'accès depuis ton compte
Spotify (Apps connectées).

## 5. Historique d'écoute

L'API Spotify ne donne ni minutes totales par artiste/titre, ni historique
au-delà des 50 derniers titres joués. On reconstruit ça nous-mêmes avec une
petite base SQLite (libSQL), alimentée de deux façons complémentaires :

- **Suivi continu** : `/api/cron/poll-history` interroge "recently played"
  et enregistre les nouvelles écoutes. À appeler toutes les ~30 min pour ne
  rien perdre (la fenêtre de 50 titres se remplit vite).
- **Import ponctuel** : ton export Spotify **"Extended streaming history"**
  (des années d'historique avec le vrai temps écouté par écoute, pas juste
  la durée du titre) pour avoir des stats profondes immédiatement au lieu
  d'attendre que le suivi continu s'accumule.

### 5.1 La base

Par défaut c'est un fichier, `./data/pulsar.db`, créé tout seul. Il lui faut un
vrai disque : en production c'est un volume Docker monté sur `/app/data`.

Sur un hébergeur sans disque persistant (Vercel), il faut une base
[Turso](https://docs.turso.tech/cli/installation) :

```bash
turso db create pulsar
turso db show pulsar --url          # -> TURSO_DATABASE_URL
turso db tokens create pulsar       # -> TURSO_AUTH_TOKEN
```

### 5.2 Activer le suivi continu

1. Ajoute `CRON_SECRET` dans `.env.local` (encore un `openssl rand -hex 32`).
2. En production, un minuteur du serveur fait le relevé toutes les 30 minutes.
   Ailleurs, un crontab convient :
   ```cron
   */30 * * * * curl -s -H "Authorization: Bearer <CRON_SECRET>" https://ton-domaine/api/cron/poll-history
   ```

### 5.3 Importer ton historique existant

1. Sur spotify.com/account/privacy, coche **Historique de streaming
   étendu** (l'export de base n'a pas le détail par écoute), puis confirme
   la demande dans le mail que Spotify envoie. Le lien de téléchargement
   arrive quelques jours plus tard et **ne marche que 14 jours** :
   télécharge le zip tout de suite.
2. Dézippe-le, puis regarde d'abord ce que le script va faire. Il écrit dans
   `./data/pulsar.db`, ou dans Turso si `TURSO_DATABASE_URL` est défini : pour
   la production, il faut donc le lancer sur la base du serveur (et en garder
   une copie avant).
   ```bash
   npm run import:history -- ./chemin/vers/le/dossier --dry-run
   ```
   Il affiche la base visée, le nombre d'écoutes, la période couverte et
   combien d'écoutes relevées seront remplacées. Rien n'est écrit.
3. Si c'est bon, lance l'import pour de vrai :
   ```bash
   npm run import:history -- ./chemin/vers/le/dossier
   ```
   Sur la période couverte par l'export, les écoutes relevées sont
   remplacées par celles de l'export, qui ont le vrai temps écouté. Les
   relevés plus récents que l'export sont gardés. Les podcasts, vidéos et
   écoutes de moins de 30 s (des titres passés) sont ignorés. Relancer le
   script, avec le même export ou un plus récent, ne crée pas de doublons.

## Déploiement

### Vercel (le plus simple)

1. Importe le repo GitHub sur Vercel.
2. Ajoute les variables d'environnement (`SPOTIFY_CLIENT_ID`,
   `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI` avec ton domaine final,
   `SPOTIFY_SETUP_KEY`, `SPOTIFY_REFRESH_TOKEN`, et si tu utilises
   l'historique : `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `CRON_SECRET`).
3. Ajoute l'URL de prod (`https://ton-domaine/api/auth/callback`) comme
   Redirect URI supplémentaire dans les settings de l'app Spotify.
4. Si le refresh token n'a pas encore été généré en prod, refais l'étape 4
   ci-dessus avec le domaine de prod.

### VPS

```bash
npm install
npm run build
npm run start   # sert sur le port 3000 par défaut
```

Mets nginx (ou Caddy) en reverse proxy devant, avec HTTPS. `next start`
gère très bien l'optimisation d'images (`next/image`) en self-hosted grâce
à `sharp`, déjà présent dans les dépendances.

## Stack

- Next.js 16 (App Router, TypeScript, Route Handlers)
- Tailwind CSS v4 pour la base, CSS à la main pour le reste (`globals.css`)
- libSQL (SQLite) pour l'historique d'écoute et les pochettes
