# Déploiement avec Dokploy

Oui — **Nordhollow Siege est compatible Dokploy**. Le jeu est une app Node.js (HTTP + WebSocket sur le même port), sans base de données.

---

## Prérequis

- VPS avec [Dokploy](https://dokploy.com) installé
- Domaine pointant vers le VPS (ex. `jeu.example.com`)
- Repo Git (GitHub, GitLab, Gitea…) ou image Docker

---

## Étapes dans Dokploy

### 1. Créer un projet

1. Ouvrir le dashboard Dokploy
2. **New Project** → nommez-le (ex. `nordhollow`)

### 2. Créer une Application

1. **Add Service** → **Application**
2. Connecter votre dépôt Git (ou upload)
3. Branche : `main` (ou la vôtre)

### 3. Build

| Paramètre | Valeur |
|-----------|--------|
| **Build type** | `Dockerfile` |
| **Dockerfile path** | `Dockerfile` (racine du repo) |
| **Docker context** | `.` |

> Alternative : **Nixpacks** fonctionne aussi (Node détecté automatiquement), mais le Dockerfile fourni est plus prévisible.

### 4. Variables d’environnement

| Clé | Valeur | Important |
|-----|--------|-----------|
| `HOST` | `0.0.0.0` | **Obligatoire** dans Docker — `127.0.0.1` bloque Traefik |
| `PORT` | `3458` | Doit correspondre au port configuré dans Dokploy |
| `NODE_ENV` | `production` | Optionnel |

### 5. Port de l’application

Dans les paramètres de l’application :

- **Port** : `3458`
- Ne pas exposer le port manuellement sur l’hôte — Dokploy/Traefik s’en charge.

### 6. Domaine

1. Onglet **Domains**
2. Ajouter : `jeu.example.com`
3. Port du conteneur : `3458`
4. Activer **HTTPS** (Let’s Encrypt automatique via Traefik)

### 7. Déployer

Cliquer **Deploy**. Au premier déploiement, le build Docker prend ~1–2 min.

---

## Vérifications

1. `https://jeu.example.com` → menu du jeu
2. Mode **PVP** → créer un salon → pas d’erreur WebSocket
3. Console navigateur (F12) :

```javascript
new WebSocket(`wss://${location.host}`).onopen = () => console.log('WS OK');
```

---

## WebSocket et PVP

- Dokploy utilise **Traefik**, qui proxifie les WebSockets automatiquement (upgrade HTTP → WS).
- Le client du jeu se connecte à `wss://votre-domaine` (géré par `pvp-network.js`).
- Aucune config Traefik supplémentaire n’est nécessaire pour le PVP.

> Si le PVP échoue après déploiement : vérifiez `HOST=0.0.0.0` et que le domaine pointe bien sur le port **3458** interne.

---

## Ressources recommandées

| Ressource | Valeur |
|-----------|--------|
| RAM | 256–512 Mo |
| CPU | 0.5–1 vCPU |
| Replicas | 1 (salons PVP en mémoire — pas de multi-réplicas) |

---

## Mises à jour

1. Push sur Git (si auto-deploy activé → redéploiement auto)
2. Sinon : **Redeploy** dans Dokploy

---

## Dépannage Dokploy

| Problème | Solution |
|----------|----------|
| 502 / site inaccessible | Vérifier `HOST=0.0.0.0`, port `3458`, logs conteneur |
| WebSocket échoue | Domaine en HTTPS ; port domaine = 3458 ; pas de `127.0.0.1` |
| Build échoue | Vérifier que `Dockerfile` est à la racine du repo |
| Certificat SSL | DNS du domaine → IP du VPS avant le deploy |
| Logs Dokploy UI ne s’affichent pas | Bug connu Traefik HTTP/2 sur certaines versions Dokploy — mettre Dokploy à jour |

---

## Différences vs déploiement manuel (PM2 + Nginx)

| | Dokploy | PM2 + Nginx |
|---|---------|-------------|
| HTTPS | Automatique (Traefik) | Certbot manuel |
| Docker | Oui | Non |
| `HOST` | `0.0.0.0` | `127.0.0.1` |
| Complexité | Faible (UI) | Moyenne (SSH) |

Les deux approches conviennent. Dokploy est plus simple si vous utilisez déjà la plateforme.

---

## Fichiers utilisés

```
Dockerfile          # Image Node 20 Alpine
.dockerignore       # Fichiers exclus du build
server.js           # Serveur HTTP + WebSocket
```

Voir aussi [DEPLOY.md](DEPLOY.md) pour le déploiement manuel sans Dokploy.
