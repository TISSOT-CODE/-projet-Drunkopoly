import { BOARD, DRINKS, JAIL_INDEX, OWNABLE, groupIndexes } from './board.js';
import { CHANCE, COMMUNITY } from './cards.js';

export const MAX_PLAYERS = 8;
export const PAWNS = ['🦩', '🐸', '🦊', '🐷', '🦄', '🐙', '🍕', '🌶️', '👑', '🚀', '🎸', '💎'];

const emptySips = () => ({ biere: 0, rose: 0, vodka: 0 });
const fmt = (drink, n) => `${n} gorgée${n > 1 ? 's' : ''} de ${DRINKS[drink].label} ${DRINKS[drink].emoji}`;

export function createRoom(code, hostId) {
  return {
    code,
    hostId,
    status: 'lobby', // lobby | playing | ended
    players: [],
    turn: 0,
    phase: 'roll', // roll | pending | end
    pending: null,
    owners: {}, // index de case -> id joueur
    pot: emptySips(),
    lastDice: null,
    rolledDouble: false,
    doublesCount: 0,
    log: [],
    decks: { chance: 0, community: 0 },
    deckOrder: null,
    updatedAt: Date.now(),
  };
}

function log(room, msg) {
  room.log.push({ t: Date.now(), msg });
  if (room.log.length > 80) room.log.shift();
}

const current = (room) => room.players[room.turn];
const byId = (room, id) => room.players.find((p) => p.id === id);

function drink(player, d, n) {
  player.sips[d] += n;
}

export function addPlayer(room, { id, name, emoji }) {
  const existing = byId(room, id);
  if (existing) {
    existing.connected = true;
    return { ok: true, player: existing };
  }
  if (room.status !== 'lobby') return { error: 'La partie a déjà commencé.' };
  if (room.players.length >= MAX_PLAYERS) return { error: `Partie pleine (${MAX_PLAYERS} max).` };
  const cleanName = String(name || '').trim().slice(0, 16);
  if (!cleanName) return { error: 'Choisis un pseudo.' };
  if (room.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    return { error: 'Pseudo déjà pris dans cette partie.' };
  }
  const pawn = PAWNS.includes(emoji) && !room.players.some((p) => p.emoji === emoji)
    ? emoji
    : PAWNS.find((e) => !room.players.some((p) => p.emoji === e));
  const player = {
    id, name: cleanName, emoji: pawn, pos: 0,
    inJail: false, jailTurns: 0, jailCards: 0,
    sips: emptySips(), connected: true,
  };
  room.players.push(player);
  log(room, `${pawn} ${cleanName} rejoint la partie.`);
  return { ok: true, player };
}

export function removePlayer(room, id) {
  if (room.status !== 'lobby') return;
  const p = byId(room, id);
  if (!p) return;
  room.players = room.players.filter((x) => x.id !== id);
  log(room, `${p.emoji} ${p.name} a quitté la partie.`);
  if (room.hostId === id && room.players[0]) room.hostId = room.players[0].id;
}

function shuffled(n, rng) {
  const a = [...Array(n).keys()];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function startGame(room, byPlayerId, rng = Math.random) {
  if (room.hostId !== byPlayerId) return { error: "Seul l'hôte peut lancer la partie." };
  if (room.status !== 'lobby') return { error: 'Partie déjà lancée.' };
  if (room.players.length < 2) return { error: 'Il faut au moins 2 joueurs.' };
  room.status = 'playing';
  room.turn = 0;
  room.phase = 'roll';
  room.deckOrder = { chance: shuffled(CHANCE.length, rng), community: shuffled(COMMUNITY.length, rng) };
  log(room, `🎉 La partie commence ! ${current(room).emoji} ${current(room).name} lance les dés en premier.`);
  return { ok: true };
}

// ---------- Loyers ----------

export function rentFor(room, index, rng = Math.random) {
  const cell = BOARD[index];
  const ownerId = room.owners[index];
  if (cell.type === 'street') {
    const full = groupIndexes(cell.tier).every((i) => room.owners[i] === ownerId);
    return { drink: cell.drink, n: cell.sips * (full ? 2 : 1), note: full ? ' (groupe complet, x2)' : '' };
  }
  if (cell.type === 'station') {
    const count = BOARD.filter((c) => c.type === 'station' && room.owners[c.index] === ownerId).length;
    return { drink: 'biere', n: count, note: count > 1 ? ` (${count} gares)` : '' };
  }
  if (cell.type === 'utility') {
    const both = BOARD.filter((c) => c.type === 'utility').every((c) => room.owners[c.index] === ownerId);
    const d1 = 1 + Math.floor(rng() * 6);
    const d2 = both ? 1 + Math.floor(rng() * 6) : 0;
    return { drink: 'rose', n: d1 + d2, note: both ? ` (dés : ${d1}+${d2})` : ` (dé : ${d1})` };
  }
  return null;
}

export function buyCost(index) {
  const cell = BOARD[index];
  if (cell.type === 'street') return { drink: cell.drink, n: cell.sips };
  if (cell.type === 'station') return { drink: 'biere', n: 1 };
  return { drink: 'rose', n: 1 };
}

// ---------- Déplacements ----------

function moveTo(room, player, to, { passStart = true } = {}) {
  if (passStart && to < player.pos) {
    log(room, `🏁 ${player.name} passe par le Départ : il distribue 2 gorgées de bière 🍺.`);
  }
  player.pos = to;
}

function sendToJail(room, player) {
  player.pos = JAIL_INDEX;
  player.inJail = true;
  player.jailTurns = 0;
  room.rolledDouble = false;
}

function finishAction(room) {
  room.pending = null;
  room.phase = 'end';
}

function land(room, player, rng) {
  const cell = BOARD[player.pos];
  log(room, `${player.emoji} ${player.name} arrive sur « ${cell.name} ».`);

  if (OWNABLE.has(cell.type)) {
    const ownerId = room.owners[cell.index];
    if (!ownerId) {
      const cost = buyCost(cell.index);
      room.pending = { type: 'buy', index: cell.index, ...cost };
      room.phase = 'pending';
      return;
    }
    if (ownerId === player.id) return finishAction(room);
    const owner = byId(room, ownerId);
    const rent = rentFor(room, cell.index, rng);
    room.pending = { type: 'rent', index: cell.index, ownerId, ownerName: owner.name, ...rent };
    room.phase = 'pending';
    return;
  }

  switch (cell.type) {
    case 'tax':
      room.pot[cell.drink] += cell.sips;
      log(room, `💸 ${cell.name} : ${fmt(cell.drink, cell.sips)} vont dans la cagnotte.`);
      return finishAction(room);
    case 'gotojail':
      room.pending = { type: 'gotojail', drink: 'biere', n: 1 };
      room.phase = 'pending';
      return;
    case 'parking': {
      const total = room.pot.biere + room.pot.rose + room.pot.vodka;
      if (!total) {
        log(room, '🅿️ La cagnotte est vide, pause tranquille.');
        return finishAction(room);
      }
      room.pending = { type: 'pot', pot: { ...room.pot } };
      room.phase = 'pending';
      return;
    }
    case 'chance':
    case 'community': {
      const deck = cell.type;
      const cards = deck === 'chance' ? CHANCE : COMMUNITY;
      const order = room.deckOrder[deck];
      const card = cards[order[room.decks[deck] % order.length]];
      room.decks[deck] += 1;
      room.pending = { type: 'card', deck, text: card.text, effect: card.effect };
      room.phase = 'pending';
      log(room, `🃏 ${deck === 'chance' ? 'Chance' : 'Tournée Générale'} : « ${card.text} »`);
      return;
    }
    default:
      return finishAction(room);
  }
}

function applyCard(room, player, effect, rng) {
  const others = room.players.filter((p) => p.id !== player.id);
  switch (effect.kind) {
    case 'self':
      drink(player, effect.drink, effect.n);
      return finishAction(room);
    case 'others':
      others.forEach((p) => drink(p, effect.drink, effect.n));
      return finishAction(room);
    case 'pot':
      room.pot[effect.drink] += effect.n;
      return finishAction(room);
    case 'jailCard':
      player.jailCards += 1;
      return finishAction(room);
    case 'jail':
      sendToJail(room, player);
      log(room, `🚔 ${player.name} file en prison.`);
      return finishAction(room);
    case 'move':
      room.pending = null;
      moveTo(room, player, effect.to);
      return land(room, player, rng);
    case 'back':
      room.pending = null;
      player.pos = (player.pos - effect.n + 40) % 40;
      return land(room, player, rng);
    default:
      return finishAction(room);
  }
}

// ---------- Actions ----------

export function act(room, playerId, action, rng = Math.random) {
  if (room.status !== 'playing') return { error: "La partie n'est pas en cours." };
  const player = current(room);
  const isHost = room.hostId === playerId;

  if (action === 'skip') {
    if (!isHost) return { error: "Seul l'hôte peut passer le tour d'un joueur." };
    log(room, `⏭️ L'hôte passe le tour de ${player.name}.`);
    room.rolledDouble = false;
    return nextTurn(room);
  }
  if (action === 'endGame') {
    if (!isHost) return { error: "Seul l'hôte peut terminer la partie." };
    room.status = 'ended';
    log(room, '🏆 Fin de la partie !');
    return { ok: true };
  }

  if (player.id !== playerId) return { error: "Ce n'est pas ton tour." };

  switch (action) {
    case 'payBail':
      if (!player.inJail || room.phase !== 'roll') return { error: 'Action impossible.' };
      player.inJail = false;
      drink(player, 'vodka', 1);
      log(room, `🥃 ${player.name} paie sa caution : 1 gorgée de vodka. Libre !`);
      return { ok: true };
    case 'useJailCard':
      if (!player.inJail || room.phase !== 'roll' || !player.jailCards) return { error: 'Action impossible.' };
      player.inJail = false;
      player.jailCards -= 1;
      log(room, `🗝️ ${player.name} utilise sa carte « Sors de prison ».`);
      return { ok: true };
    case 'roll':
      return roll(room, player, rng);
    case 'buy':
    case 'decline':
      return resolveBuy(room, player, action === 'buy');
    case 'ack':
      return ack(room, player, rng);
    case 'endTurn':
      if (room.phase !== 'end') return { error: 'Termine ton action avant.' };
      if (room.rolledDouble && !player.inJail) {
        room.phase = 'roll';
        room.rolledDouble = false;
        log(room, `🎲 Double ! ${player.name} rejoue.`);
        return { ok: true };
      }
      return nextTurn(room);
    default:
      return { error: 'Action inconnue.' };
  }
}

function roll(room, player, rng) {
  if (room.phase !== 'roll') return { error: 'Tu as déjà lancé les dés.' };
  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  const isDouble = d1 === d2;
  room.lastDice = [d1, d2];
  log(room, `🎲 ${player.name} fait ${d1} + ${d2}${isDouble ? ' (double !)' : ''}.`);

  if (player.inJail) {
    if (isDouble) {
      player.inJail = false;
      log(room, `🔓 ${player.name} sort de prison grâce au double.`);
    } else {
      player.jailTurns += 1;
      if (player.jailTurns < 3) {
        log(room, `🔒 ${player.name} reste en prison (${player.jailTurns}/3).`);
        room.rolledDouble = false;
        room.phase = 'end';
        return { ok: true };
      }
      player.inJail = false;
      drink(player, 'vodka', 1);
      log(room, `🥃 3e tour en prison : ${player.name} boit 1 gorgée de vodka et sort.`);
    }
    room.rolledDouble = false; // pas de rejeu en sortant de prison
  } else if (isDouble) {
    room.doublesCount += 1;
    if (room.doublesCount >= 3) {
      sendToJail(room, player);
      log(room, `🚔 3 doubles d'affilée : ${player.name} va en prison !`);
      room.phase = 'end';
      return { ok: true };
    }
    room.rolledDouble = true;
  } else {
    room.rolledDouble = false;
  }

  moveTo(room, player, (player.pos + d1 + d2) % 40);
  land(room, player, rng);
  return { ok: true };
}

function resolveBuy(room, player, buy) {
  const p = room.pending;
  if (!p || p.type !== 'buy') return { error: 'Rien à acheter.' };
  const cell = BOARD[p.index];
  if (buy) {
    room.owners[p.index] = player.id;
    drink(player, p.drink, p.n);
    log(room, `🏠 ${player.name} achète « ${cell.name} » et boit ${fmt(p.drink, p.n)}.`);
  } else {
    log(room, `🙅 ${player.name} n'achète pas « ${cell.name} ».`);
  }
  finishAction(room);
  return { ok: true };
}

function ack(room, player, rng) {
  const p = room.pending;
  if (!p || p.type === 'buy') return { error: 'Rien à valider.' };
  switch (p.type) {
    case 'rent':
      drink(player, p.drink, p.n);
      log(room, `🍻 ${player.name} boit ${fmt(p.drink, p.n)} pour ${p.ownerName}${p.note || ''}.`);
      finishAction(room);
      break;
    case 'gotojail':
      drink(player, 'biere', 1);
      sendToJail(room, player);
      log(room, `🚔 ${player.name} boit 1 gorgée de bière et part en prison.`);
      finishAction(room);
      break;
    case 'pot': {
      const parts = Object.entries(room.pot).filter(([, n]) => n > 0);
      parts.forEach(([d, n]) => drink(player, d, n));
      log(room, `🅿️ ${player.name} vide la cagnotte : ${parts.map(([d, n]) => fmt(d, n)).join(', ')}.`);
      room.pot = emptySips();
      finishAction(room);
      break;
    }
    case 'card':
      applyCard(room, player, p.effect, rng);
      break;
    default:
      finishAction(room);
  }
  return { ok: true };
}

function nextTurn(room) {
  room.pending = null;
  room.rolledDouble = false;
  room.doublesCount = 0;
  room.turn = (room.turn + 1) % room.players.length;
  room.phase = 'roll';
  const next = current(room);
  log(room, `👉 Au tour de ${next.emoji} ${next.name}${next.inJail ? ' (en prison)' : ''}.`);
  return { ok: true };
}

// État envoyé aux clients
export function publicState(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    players: room.players,
    turn: room.turn,
    currentId: room.players[room.turn]?.id ?? null,
    phase: room.phase,
    pending: room.pending,
    owners: room.owners,
    pot: room.pot,
    lastDice: room.lastDice,
    rolledDouble: room.rolledDouble,
    log: room.log.slice(-40),
  };
}
