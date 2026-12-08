# 🍻 Drunkopoly

Monopoly alcoolisé, multijoueur en temps réel sur téléphone. On paie les loyers en gorgées : 🍺 bière pour les rues pas chères, 🍷 rosé au milieu, 🥃 vodka pour les plus chères.

> Réservé aux adultes. Buvez avec modération et ne prenez pas le volant.

## Règles

| Groupe | Boisson | Loyer |
|---|---|---|
| Marron | 🍺 | 1 gorgée |
| Bleu clair | 🍺 | 2 |
| Rose | 🍷 | 1 |
| Orange | 🍷 | 2 |
| Rouge | 🍷 | 3 |
| Jaune | 🥃 | 1 |
| Vert | 🥃 | 2 |
| Bleu foncé | 🥃 | 3 |

- **Acheter** une case = boire une fois son loyer. Si tu as tout le groupe, le loyer est doublé.
- **Gares** : 1 gorgée de bière par gare possédée. **Compagnies** : 1 dé de gorgées de rosé (2 dés si tu as les deux).
- **Taxes** : les gorgées vont dans la **cagnotte**. Celui qui tombe sur le **Parc Gratuit** la boit en entier.
- **Départ** : en passant, tu distribues 2 gorgées de bière.
- **Prison** : pour sortir, il faut un double, 1 gorgée de vodka (caution) ou une carte « Sors de prison ». Au 3e échec, tu bois 1 gorgée de vodka et tu sors. Case « Allez en prison » : 1 gorgée de bière, puis direction la prison.
- **Doubles** : tu rejoues. 3 doubles d'affilée et tu pars en prison.
- Cartes **Chance** et **Tournée Générale** : des défis et des effets à appliquer à la table.

## Lancer en local

```bash
npm install
npm start        # http://localhost:3000
npm test         # tests des règles
```

## Déployer sur Coolify

1. **+ New Resource**, puis **Public/Private Repository (GitHub App)**, et choisis ce repo, branche `main`.
2. **Build Pack** : `Dockerfile`.
3. **Ports Exposes** : `3000`.
4. **Domains** : ton domaine, par ex. `https://drunkopoly.mondomaine.fr`. Coolify génère le certificat HTTPS.
5. Clique sur **Deploy**. Avec l'auto-deploy activé, chaque push sur `main` redéploie l'appli.

Il n'y a ni base de données ni variable d'environnement à configurer. Les parties sont gardées en mémoire, donc un redéploiement coupe les parties en cours. Une partie inactive est supprimée au bout de 12 h. Les WebSockets passent sans réglage par le proxy de Coolify.

## Structure

```
server/board.js   plateau (40 cases)
server/cards.js   cartes Chance / Tournée Générale
server/game.js    règles du jeu
server/index.js   serveur Express + Socket.io
public/           front (HTML/CSS/JS, mobile-first)
test/             tests des règles (node --test)
```
