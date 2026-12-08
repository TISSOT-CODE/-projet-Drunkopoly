import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, addPlayer, startGame, act, rentFor } from '../server/game.js';

// rng qui renvoie des valeurs choisies : die(v) -> valeur qui donne le dé v
const die = (v) => (v - 1) / 6 + 0.01;
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

function setup() {
  const room = createRoom('TEST', 'a');
  addPlayer(room, { id: 'a', name: 'Alice', emoji: '🦩' });
  addPlayer(room, { id: 'b', name: 'Bob', emoji: '🐸' });
  startGame(room, 'a', () => 0.5);
  return room;
}

test('lobby : pseudo unique et 2 joueurs minimum', () => {
  const room = createRoom('X', 'a');
  addPlayer(room, { id: 'a', name: 'Alice' });
  assert.ok(addPlayer(room, { id: 'c', name: 'alice' }).error);
  assert.ok(startGame(room, 'a').error);
  assert.ok(startGame(room, 'zzz').error);
});

test("achat d'une rue : on boit le prix, on devient propriétaire", () => {
  const room = setup();
  act(room, 'a', 'roll', seq(die(1), die(2))); // 3 -> Rue de la Mousse Tiède
  assert.equal(room.players[0].pos, 3);
  assert.equal(room.pending.type, 'buy');
  act(room, 'a', 'buy');
  assert.equal(room.owners[3], 'a');
  assert.equal(room.players[0].sips.biere, 1);
  assert.equal(room.phase, 'end');
  act(room, 'a', 'endTurn');
  assert.equal(room.players[room.turn].id, 'b');
});

test('loyer doublé quand le groupe est complet', () => {
  const room = setup();
  room.owners[37] = 'a';
  assert.equal(rentFor(room, 37).n, 3);
  room.owners[39] = 'a';
  assert.equal(rentFor(room, 37).n, 6);
});

test('loyer payé par un autre joueur', () => {
  const room = setup();
  room.owners[3] = 'b';
  act(room, 'a', 'roll', seq(die(1), die(2)));
  assert.equal(room.pending.type, 'rent');
  assert.ok(act(room, 'b', 'ack').error, "pas le tour de Bob");
  act(room, 'a', 'ack');
  assert.equal(room.players[0].sips.biere, 1);
});

test('double : le joueur rejoue ; 3 doubles = prison', () => {
  const room = setup();
  act(room, 'a', 'roll', seq(die(1), die(1))); // case 2, Tournée Générale
  act(room, 'a', 'ack', seq(0.5));
  // selon la carte, on peut avoir bougé ; on force la fin d'action
  room.pending = null; room.phase = 'end';
  act(room, 'a', 'endTurn');
  assert.equal(room.players[room.turn].id, 'a');
  assert.equal(room.phase, 'roll');
  room.players[0].pos = 0;
  act(room, 'a', 'roll', seq(die(3), die(3)));
  room.pending = null; room.phase = 'end';
  act(room, 'a', 'endTurn');
  act(room, 'a', 'roll', seq(die(2), die(2)));
  assert.equal(room.players[0].inJail, true);
  assert.equal(room.players[0].pos, 10);
});

test('prison : 3 échecs = gorgée de vodka et sortie', () => {
  const room = setup();
  const a = room.players[0];
  a.inJail = true; a.pos = 10;
  for (let i = 0; i < 2; i++) {
    act(room, 'a', 'roll', seq(die(1), die(2)));
    assert.equal(a.inJail, true);
    act(room, 'a', 'endTurn');
    act(room, 'b', 'skip'); // hôte = a, donc refusé
    room.turn = 0; room.phase = 'roll';
  }
  act(room, 'a', 'roll', seq(die(1), die(2)));
  assert.equal(a.inJail, false);
  assert.equal(a.sips.vodka, 1);
  assert.equal(a.pos, 13);
});

test('taxe -> cagnotte, Parc gratuit -> on boit la cagnotte', () => {
  const room = setup();
  const a = room.players[0];
  act(room, 'a', 'roll', seq(die(1), die(3))); // case 4, taxe 2 rosé
  assert.equal(room.pot.rose, 2);
  room.phase = 'roll'; a.pos = 16;
  act(room, 'a', 'roll', seq(die(1), die(3))); // case 20
  assert.equal(room.pending.type, 'pot');
  act(room, 'a', 'ack');
  assert.equal(a.sips.rose, 2);
  assert.equal(room.pot.rose, 0);
});

test('Allez en prison', () => {
  const room = setup();
  const a = room.players[0];
  a.pos = 26;
  act(room, 'a', 'roll', seq(die(1), die(3)));
  assert.equal(room.pending.type, 'gotojail');
  act(room, 'a', 'ack');
  assert.equal(a.inJail, true);
  assert.equal(a.pos, 10);
  assert.equal(a.sips.biere, 1);
});
