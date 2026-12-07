# Blue Archive Guess Who (1v1 Online)

Application web multijoueur **1v1** (*Guess Who?*) dédiée à **Blue Archive**, conçue pour deux joueurs humains sans bot ni IA, avec assets optimisés localement (aucun hotlink image en production), interface **EN / JP**, et durcissement complet pour déploiement public sur Internet.

## Architecture

- `scripts/fetch_roster.py` : collecte les élèves jouables (SchaleDB EN + JP) et les PNJ féminins (Blue Archive Wiki `Category:NPC`), génère les sprites WebP dans `public/assets/sprites/`, les avatars carrés `160×160` dans `public/assets/avatars/`, les logos blancs dans `public/assets/logos/` et `data/roster.json`.
- `server/` : serveur Node.js (`Express` + `ws` + `helmet` + `express-rate-limit` + `server/security.js`) gérant les salons 1v1 en mémoire, la confidentialité stricte des cartes secrètes, le nettoyage automatique des salons (5 min vides / 2 h inactifs), les protections anti-flood / CSWSH / prototype pollution, et le service exclusif du build `dist/` en production.
- `src/` : interface React + Vite + TypeScript (`base: './'`) compatible racine ou sous-chemin derrière reverse proxy.

## Démarrage en local

### Prérequis
- **Node.js** 20+ et **npm**
- **Python 3** avec `Pillow` et `requests` (uniquement pour régénérer le roster)

```bash
# 1. Installer les dépendances Node
npm install

# 2. (Optionnel) Régénérer le roster et les assets locaux
npm run fetch-roster

# 3. Mode développement (backend :3005 + Vite HMR :5173)
npm run dev

# 4. Build & exécution production (sert dist/ + API + WebSocket sur :3005)
npm run build
NODE_ENV=production PORT=3005 npm start

# 5. Lancer la suite de tests automatisés de sécurité
npm run test:security
```

## Variables d'environnement de production

| Variable | Défaut | Description |
| --- | --- | --- |
| `PORT` | `3005` | Port HTTP / WebSocket d'écoute du serveur Node. |
| `NODE_ENV` | `development` | Mettre `production` sur Internet (désactive l'exception `localhost:5173` pour `Origin`). |
| `TRUST_PROXY` | `false` | Mettre `1` (ou `true`) derrière Nginx/Cloudflare pour lire l'IP client réelle (`CF-Connecting-IP` / `X-Forwarded-For`). |
| `ALLOWED_ORIGINS` | *(vide)* | Liste d'origines autorisées pour les upgrades WebSocket, séparées par des virgules (ex. `https://monsite.com`). En plus du même `Host`, seules ces origines sont acceptées. |
| `REQUIRE_WS_ORIGIN` | `false` | Mettre `true` en production stricte pour refuser tout client WebSocket sans en-tête `Origin`. |
| `MAX_WS_PER_IP` | `10` | Nombre max de connexions WebSocket simultanées par adresse IP. |
| `MAX_WS_GLOBAL` | `200` | Plafond global de connexions WebSocket simultanées. |
| `MAX_ROOMS` | `100` | Nombre maximal de salons actifs en mémoire simultanément. |

## Déploiement sur sous-chemin — Configuration Nginx durcie

L'application utilise des chemins relatifs (`base: './'`, `./api/...`, `./assets/...`, WebSocket `./ws`), ce qui permet de l'héberger aussi bien à la racine (`https://monsite.com/`) que dans un sous-dossier (`https://monsite.com/ba-guess-who/`).

Exemple complet pour Nginx (dans le bloc `http {}` puis dans `server {}`) :

```nginx
# Dans http { ... } : zones de rate limiting & connexion par IP
limit_req_zone  $binary_remote_addr zone=ba_gw_api:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=ba_gw_conn:10m;

# Dans server { ... } :
location = /ba-guess-who {
    return 301 /ba-guess-who/;
}

location /ba-guess-who/ {
    proxy_pass http://127.0.0.1:3005/;
    proxy_http_version 1.1;

    # Protection anti-flood & limites de taille
    limit_req zone=ba_gw_api burst=40 nodelay;
    limit_conn ba_gw_conn 20;
    client_max_body_size 32k;

    # Indispensable pour le WebSocket temps réel (/ws) et la vérification CSWSH (Origin / Host)
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Timeouts adaptés aux parties calmes sans blocage Slowloris
    proxy_connect_timeout 10s;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
```

Côté Node.js en production derrière ce bloc Nginx :

```bash
NODE_ENV=production PORT=3005 TRUST_PROXY=1 ALLOWED_ORIGINS=https://monsite.com REQUIRE_WS_ORIGIN=true npm start
```

## Mettre à jour le roster plus tard

```bash
python3 scripts/fetch_roster.py
npm run build
```
