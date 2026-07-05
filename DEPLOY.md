# Déploiement VPS — Nordhollow Siege

Guide pour héberger le jeu sur un VPS Linux (Ubuntu/Debian) avec HTTPS et PVP WebSocket.

**Prérequis :**
- Un VPS (1 vCPU, 1 Go RAM suffisent)
- Un nom de domaine pointant vers l’IP du VPS (ex. `jeu.example.com`)
- Accès SSH

> **Dokploy ?** Oui, compatible. Guide dédié : **[DEPLOY-DOKPLOY.md](DEPLOY-DOKPLOY.md)** (Dockerfile inclus).

---

## 1. Préparer le serveur

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ufw
```

### Node.js 20 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # v20.x
```

### Utilisateur dédié (recommandé)

```bash
sudo adduser --disabled-password --gecos "" nordhollow
sudo usermod -aG sudo nordhollow   # optionnel
```

---

## 2. Déployer le code

En tant qu’utilisateur `nordhollow` (ou votre user) :

```bash
cd ~
git clone <URL_DE_VOTRE_REPO> "Nordhollow Siege"
cd "Nordhollow Siege"
```

Sans git, copiez le dossier du projet via `scp` / SFTP.

Vérification locale :

```bash
HOST=127.0.0.1 PORT=3458 node server.js
# Ctrl+C après test — le jeu ne doit être accessible que via le reverse proxy en prod
```

---

## 3. Process manager (PM2)

```bash
sudo npm install -g pm2
cd ~/"Nordhollow Siege"
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup   # exécuter la commande sudo affichée
```

Commandes utiles :

```bash
pm2 status
pm2 logs nordhollow
pm2 restart nordhollow
```

---

## 4. Reverse proxy + HTTPS

Deux options : **Caddy** (plus simple) ou **Nginx**.

### Option A — Caddy (recommandé)

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Copier et adapter la config :

```bash
sudo cp deploy/Caddyfile.example /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile   # remplacer jeu.example.com
sudo systemctl reload caddy
sudo systemctl enable caddy
```

Caddy obtient automatiquement le certificat Let’s Encrypt.

### Option B — Nginx + Certbot

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/nordhollow
sudo nano /etc/nginx/sites-available/nordhollow   # remplacer jeu.example.com
sudo ln -s /etc/nginx/sites-available/nordhollow /etc/nginx/sites-enabled/
sudo nginx -t
sudo certbot --nginx -d jeu.example.com
sudo systemctl reload nginx
```

---

## 5. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

**Ne pas** ouvrir le port `3458` : Node écoute uniquement sur `127.0.0.1`.

---

## 6. Variables d’environnement

| Variable | Défaut | Production |
|----------|--------|------------|
| `HOST` | `127.0.0.1` | `127.0.0.1` (derrière proxy) |
| `PORT` | `3458` | `3458` ou autre port local |

Définies dans `deploy/ecosystem.config.cjs` pour PM2.

---

## 7. Vérifications post-déploiement

1. **HTTPS** : `https://jeu.example.com` charge le menu
2. **WebSocket PVP** : menu PVP → créer un salon (pas d’erreur de connexion)
3. **En-têtes sécurité** : [securityheaders.com](https://securityheaders.com) (optionnel)
4. **Process** : `pm2 status` → `online`
5. **Logs** : `pm2 logs nordhollow` sans erreurs répétées

Test WebSocket depuis le navigateur (console) :

```javascript
new WebSocket(`wss://${location.host}`).onopen = () => console.log('WS OK');
```

---

## 8. Mises à jour

```bash
cd ~/"Nordhollow Siege"
git pull
pm2 restart nordhollow
```

---

## 9. Monitoring minimal (optionnel)

- **Uptime** : [UptimeRobot](https://uptimerobot.com) sur `https://jeu.example.com`
- **Alertes PM2** : `pm2 install pm2-logrotate`

---

## 10. Limites connues

| Sujet | Détail |
|-------|--------|
| Progression / pièces | Stockées dans le navigateur (`localStorage`), pas sur le VPS |
| Salons PVP | En mémoire — perdus si Node redémarre |
| Three.js | Chargé depuis cdn.jsdelivr.net (connexion Internet requise côté client) |
| Charge | Adapté à un trafic hobby ; pas de cluster multi-instances |

Pour un PVP public à grande échelle : rate limiting Nginx par IP, hébergement local de Three.js, comptes serveur (hors scope actuel).

---

## Dépannage

| Problème | Piste |
|----------|-------|
| « Connexion WebSocket impossible » | Vérifier `Upgrade` / `Connection` dans Nginx ; Caddy gère ça nativement |
| 502 Bad Gateway | `pm2 status` — Node doit tourner sur `127.0.0.1:3458` |
| Certificat SSL | DNS du domaine doit pointer vers le VPS avant Certbot/Caddy |
| PVP ne démarre pas | Ouvrir la console navigateur ; vérifier `wss://` (pas `ws://` en HTTPS) |
| Port déjà utilisé | Changer `PORT` dans `ecosystem.config.cjs` et le `proxy_pass` / `reverse_proxy` |

---

## Fichiers fournis

```
deploy/
├── ecosystem.config.cjs   # PM2
├── Caddyfile.example      # Caddy
└── nginx.conf.example     # Nginx
```
