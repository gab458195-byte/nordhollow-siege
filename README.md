# Nordhollow Siege — FPS Zombie

Jeu FPS zombie dans le navigateur, style **Frag Pro Shooter** (HUD arcade) × **Skyrim** (ambiance nordique).

## Lancer le jeu

**Méthode simple (Windows)** : double-cliquez sur `LANCER-JEU.bat`

Ou dans un terminal, depuis ce dossier :

```bash
node server.js
```

Puis ouvrez **http://localhost:3458** dans Chrome ou Edge.

> `npx serve` peut échouer si npm a un problème de certificat SSL sur votre réseau. Le script `server.js` fonctionne sans téléchargement externe.

## Déploiement VPS

- **Dokploy** (recommandé si vous utilisez déjà Dokploy) : **[DEPLOY-DOKPLOY.md](DEPLOY-DOKPLOY.md)**
- **Manuel** (PM2 + Caddy/Nginx) : **[DEPLOY.md](DEPLOY.md)**

Fichiers : `Dockerfile`, dossier `deploy/`.

## Contrôles

| Touche | Action |
|--------|--------|
| WASD | Se déplacer |
| Souris | Viser |
| Clic gauche | Tirer |
| Shift | Sprint |
| R | Recharger |
| E | Armurerie (entre les vagues) |

## Fonctionnalités

- **10 cœurs** — chaque coup de zombie enlève **2 cœurs**
- **Vagues progressives** avec difficulté croissante
- **1 boss par vague** (plus gros, plus résistant, plus de pièces)
- **Pièces** ramassées au sol pour acheter de meilleures armes
- **5 armes** : Pistolet de fer → Blaster Daedrique
- **Boosters aléatoires** : soin, dégâts, vitesse, bouclier, fortune
- **Défis quotidiens** (3 par jour, récompenses en pièces)
- **Cadeau quotidien** (coffre nordique)
