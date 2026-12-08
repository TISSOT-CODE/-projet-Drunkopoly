// Plateau Drunkopoly : 40 cases, du moins cher (bière) au plus cher (vodka).
// Noms de rues inventés (pas ceux du Monopoly officiel).

export const DRINKS = {
  biere: { label: 'bière', emoji: '🍺' },
  rose: { label: 'rosé', emoji: '🍷' },
  vodka: { label: 'vodka', emoji: '🥃' },
};

// tier -> boisson, gorgées de loyer, couleur du groupe
export const TIERS = {
  1: { drink: 'biere', sips: 1, color: '#8B5A2B' },
  2: { drink: 'biere', sips: 2, color: '#7EC8E3' },
  3: { drink: 'rose', sips: 1, color: '#E86FA8' },
  4: { drink: 'rose', sips: 2, color: '#F39C35' },
  5: { drink: 'rose', sips: 3, color: '#E0393E' },
  6: { drink: 'vodka', sips: 1, color: '#F2D33C' },
  7: { drink: 'vodka', sips: 2, color: '#2FA35B' },
  8: { drink: 'vodka', sips: 3, color: '#1F4FA8' },
};

const street = (name, tier) => ({ type: 'street', name, tier, ...TIERS[tier] });
const station = (name) => ({ type: 'station', name, drink: 'biere', color: '#333' });
const utility = (name) => ({ type: 'utility', name, drink: 'rose', color: '#9AA5B1' });

export const BOARD = [
  { type: 'start', name: 'Départ' },
  street('Impasse du Fût Percé', 1),
  { type: 'community', name: 'Tournée Générale' },
  street('Rue de la Mousse Tiède', 1),
  { type: 'tax', name: "Taxe sur l'Apéro", drink: 'rose', sips: 2 },
  station('Gare de la Buvette'),
  street('Allée du Demi', 2),
  { type: 'chance', name: 'Chance' },
  street('Rue de la Pinte', 2),
  street('Bd de la Happy Hour', 2),
  { type: 'jail', name: 'Prison / Simple visite' },
  street('Rue du Rosé Piscine', 3),
  utility('Compagnie des Glaçons'),
  street('Av. de la Glacière', 3),
  street('Place du Pique-Nique', 3),
  station('Gare du Bar-Tabac'),
  street('Quai de la Terrasse', 4),
  { type: 'community', name: 'Tournée Générale' },
  street("Rue de l'Apéro Dînatoire", 4),
  street('Bd du Coucher de Soleil', 4),
  { type: 'parking', name: 'Parc Gratuit (cagnotte)' },
  street('Av. de Provence', 5),
  { type: 'chance', name: 'Chance' },
  street('Rue du Bouchon', 5),
  street('Place du Magnum', 5),
  station('Gare du Camping'),
  street('Rue du Shot Glacé', 6),
  street('Av. de la Pomme Verte', 6),
  utility('Compagnie du Tire-Bouchon'),
  street("Allée de l'Énergie", 6),
  { type: 'gotojail', name: 'Allez en prison' },
  street('Bd du Comptoir', 7),
  street('Av. des Shooters', 7),
  { type: 'community', name: 'Tournée Générale' },
  street('Rue du Dernier Métro', 7),
  station("Gare de l'After"),
  { type: 'chance', name: 'Chance' },
  street('Av. du Carré VIP', 8),
  { type: 'tax', name: 'Taxe de Luxe', drink: 'vodka', sips: 1 },
  street('Rue de la Gueule de Bois', 8),
].map((c, index) => ({ index, ...c }));

export const JAIL_INDEX = 10;
export const OWNABLE = new Set(['street', 'station', 'utility']);

export function groupIndexes(tier) {
  return BOARD.filter((c) => c.type === 'street' && c.tier === tier).map((c) => c.index);
}
