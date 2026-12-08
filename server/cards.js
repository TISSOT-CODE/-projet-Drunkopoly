// Cartes originales. effect.kind :
//   text        -> défi à faire à la table, le joueur valide
//   self        -> le joueur boit {drink, n}
//   others      -> tous les autres boivent {drink, n}
//   pot         -> le joueur verse {drink, n} dans la cagnotte
//   move        -> va à la case {to} (passe par le Départ si besoin)
//   back        -> recule de {n} cases
//   jail        -> va en prison
//   jailCard    -> carte "sors de prison" à garder

export const CHANCE = [
  { text: 'Tu inventes un pas de danse. Tout le monde le copie, le dernier boit 1 gorgée.', effect: { kind: 'text' } },
  { text: "Cul sec collectif : tout le monde boit 1 gorgée de bière, sauf toi.", effect: { kind: 'others', drink: 'biere', n: 1 } },
  { text: 'Avance jusqu’au Départ.', effect: { kind: 'move', to: 0 } },
  { text: 'Direction la Rue de la Gueule de Bois.', effect: { kind: 'move', to: 39 } },
  { text: 'Va prendre un verre Place du Magnum.', effect: { kind: 'move', to: 24 } },
  { text: 'Recule de 3 cases, tu as oublié ta veste.', effect: { kind: 'back', n: 3 } },
  { text: 'Contrôle d’alcoolémie : direct en prison.', effect: { kind: 'jail' } },
  { text: 'Sors de prison gratuitement. Garde cette carte.', effect: { kind: 'jailCard' } },
  { text: 'Tu as raconté une blague nulle : 1 gorgée de rosé.', effect: { kind: 'self', drink: 'rose', n: 1 } },
  { text: 'Désigne un joueur : il boit 2 gorgées de la boisson de son choix.', effect: { kind: 'text' } },
  { text: 'Pierre-feuille-ciseaux avec le joueur à ta droite. Le perdant boit 2 gorgées.', effect: { kind: 'text' } },
  { text: 'Tu offres ta tournée à la cagnotte : 2 gorgées de bière dedans.', effect: { kind: 'pot', drink: 'biere', n: 2 } },
  { text: 'Shot de la chance ! 1 gorgée de vodka.', effect: { kind: 'self', drink: 'vodka', n: 1 } },
  { text: 'Tu deviens le maître du pouce : le dernier à poser son pouce sur la table quand tu le fais boit 1 gorgée.', effect: { kind: 'text' } },
];

export const COMMUNITY = [
  { text: 'Anniversaire surprise ! Tout le monde boit 1 gorgée de rosé à ta santé.', effect: { kind: 'others', drink: 'rose', n: 1 } },
  { text: 'Tu as cassé un verre : 2 gorgées de bière.', effect: { kind: 'self', drink: 'biere', n: 2 } },
  { text: 'Le joueur à ta gauche boit 1 gorgée de la boisson de son choix.', effect: { kind: 'text' } },
  { text: 'Thème ! Choisis une catégorie (marques de bière, pays...). Le premier qui sèche boit 2 gorgées.', effect: { kind: 'text' } },
  { text: "Sors de prison gratuitement. Garde cette carte.", effect: { kind: 'jailCard' } },
  { text: 'Avance jusqu’au Départ.', effect: { kind: 'move', to: 0 } },
  { text: 'Retour à la Gare de la Buvette.', effect: { kind: 'move', to: 5 } },
  { text: 'Taxe d’ambiance : verse 1 gorgée de vodka dans la cagnotte.', effect: { kind: 'pot', drink: 'vodka', n: 1 } },
  { text: 'Je n’ai jamais... : lance un « je n’ai jamais », ceux qui l’ont fait boivent 1 gorgée.', effect: { kind: 'text' } },
  { text: 'Tournée générale de bière : tout le monde sauf toi, 2 gorgées.', effect: { kind: 'others', drink: 'biere', n: 2 } },
  { text: 'Tu parles anglais jusqu’à ton prochain tour. Chaque mot en français = 1 gorgée.', effect: { kind: 'text' } },
  { text: 'Trinque avec le joueur de ton choix : vous buvez chacun 1 gorgée de rosé.', effect: { kind: 'self', drink: 'rose', n: 1 } },
  { text: 'Contrôle surprise : en prison !', effect: { kind: 'jail' } },
];
