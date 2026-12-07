# Blue Archive Guess Who (1v1 Online)

Application web multijoueur **1v1** (*Qui est-ce ?*) dédiée à **Blue Archive**, conçue pour deux joueurs humains sans bot ni IA, avec assets hébergés localement (aucun hotlink externe en production) et compatibilité complète sur sous-chemin derrière reverse proxy.

## Architecture

- `scripts/fetch_roster.py` : collecte les élèves jouables (SchaleDB EN + JP) et les PNJ féminins (Blue Archive Wiki `Category:NPC`), détoure/redimensionne les sprites en WebP dans `public/assets/sprites/`, prépare les logos blancs d'académies dans `public/assets/logos/` et génère `data/roster.json`.
- `server/` : serveur Node.js léger (`Express` + `ws`) gérant les salons 1v1 en mémoire, la confidentialité des cartes secrètes, la reconnexion automatique, le nettoyage des salons inactifs (2 h) et le service du build statique en production (`PORT`, défaut `3005`).
- `src/` : interface React + Vite + TypeScript (`base: './'`) avec cartes au ratio `7:10`, cadrage automatique via `focal_x`, aperçu HD au clic droit / loupe, HUD complet et chat repliable.

## Démarrage en local

### Prérequis
- **Node.js** 20+ et **npm**
- **Python 3** avec `Pillow` et `requests` (uniquement pour régénérer le roster)

### Installation & lancement

```bash
# 1. Installer les dépendances Node
npm install

# 2. (Déjà fait) Collecter / régénérer le roster et les sprites locaux
npm run fetch-roster

# 3. Mode développement (backend sur :3005 + Vite HMR sur :5173)
npm run dev

# 4. Build & exécution production (sert le frontend + API + WebSocket sur :3005)
npm run build
PORT=3005 npm start
```

## Mettre à jour le roster plus tard

Lorsque de nouvelles élèves sortent sur JP/Global ou que de nouveaux PNJ apparaissent sur le wiki :

```bash
python3 scripts/fetch_roster.py
npm run build
```

Vous pouvez aussi désactiver manuellement un personnage précis dans `data/roster.json` en passant son champ `"enabled": false` puis en redémarrant le serveur Node.

## Déploiement sur sous-chemin (exemple Nginx)

L'application utilise des chemins relatifs (`base: './'`, `./api/...`, `./assets/...`, WebSocket `./ws`), ce qui permet de l'héberger aussi bien à la racine (`https://monsite.com/`) que dans un sous-dossier (`https://monsite.com/ba-guess-who/`).

Exemple de bloc Nginx :

```nginx
# Redirection propre sans slash final -> avec slash final
location = /ba-guess-who {
    return 301 /ba-guess-who/;
}

location /ba-guess-who/ {
    proxy_pass http://127.0.0.1:3005/;
    proxy_http_version 1.1;

    # Indispensable pour le WebSocket temps réel (/ws)
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Évite la coupure des connexions WebSocket pendant une partie calme
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
```
