/* global io */
const $ = (s) => document.querySelector(s);
const socket = io();

// ---------- Identité locale (persistée pour pouvoir se reconnecter) ----------
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* */ } },
};
let playerId = store.get('dk_id');
if (!playerId) {
  playerId = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-zA-Z0-9-]/g, '');
  store.set('dk_id', playerId);
}

let BOARD = [];
let DRINKS = {};
let PAWNS = [];
let state = null;
let myEmoji = store.get('dk_emoji') || '🦩';
let lastDiceKey = '';

// ---------- Utilitaires ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (d, n) => `${n} gorgée${n > 1 ? 's' : ''} de ${DRINKS[d].label} ${DRINKS[d].emoji}`;
const me = () => state?.players.find((p) => p.id === playerId);
const playerById = (id) => state?.players.find((p) => p.id === id);
const isMyTurn = () => state?.currentId === playerId;
const isHost = () => state?.hostId === playerId;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 3000);
}

function show(screen) {
  for (const s of ['home', 'lobby', 'game']) $(`#screen-${s}`).classList.toggle('hidden', s !== screen);
}

function inviteLink() {
  return `${location.origin}/?code=${state.code}`;
}
async function share() {
  const url = inviteLink();
  if (navigator.share) {
    try { await navigator.share({ title: 'Drunkopoly', text: `Rejoins ma partie de Drunkopoly (code ${state.code})`, url }); return; } catch { /* annulé */ }
  }
  try { await navigator.clipboard.writeText(url); toast('Lien copié !'); } catch { toast(url); }
}

// ---------- Accueil ----------
function renderPawnPicker() {
  $('#pawn-picker').innerHTML = PAWNS.map((e) => `<button type="button" class="${e === myEmoji ? 'sel' : ''}" data-e="${e}">${e}</button>`).join('');
}
$('#pawn-picker').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  myEmoji = b.dataset.e;
  store.set('dk_emoji', myEmoji);
  renderPawnPicker();
});

function identity() {
  const name = $('#in-name').value.trim();
  store.set('dk_name', name);
  return { playerId, name, emoji: myEmoji };
}

function onJoined(res, errEl) {
  if (res?.error) { $(errEl).textContent = res.error; return; }
  store.set('dk_code', res.code);
  history.replaceState(null, '', `/?code=${res.code}`);
}

$('#btn-create').addEventListener('click', () => {
  $('#home-error').textContent = '';
  socket.emit('create', identity(), (res) => onJoined(res, '#home-error'));
});
$('#btn-join').addEventListener('click', () => {
  $('#home-error').textContent = '';
  const code = $('#in-code').value.trim().toUpperCase();
  if (code.length !== 4) { $('#home-error').textContent = 'Le code fait 4 lettres.'; return; }
  socket.emit('join', { ...identity(), code }, (res) => onJoined(res, '#home-error'));
});
$('#in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });

// ---------- Lobby ----------
$('#btn-start').addEventListener('click', () => socket.emit('start', (res) => { if (res?.error) $('#lobby-error').textContent = res.error; }));
$('#btn-share').addEventListener('click', share);
$('#btn-share2').addEventListener('click', share);
$('#btn-leave').addEventListener('click', () => {
  socket.emit('leave');
  store.del('dk_code');
  state = null;
  history.replaceState(null, '', '/');
  show('home');
});

function renderLobby() {
  $('#lobby-code').textContent = state.code;
  $('#lobby-players').innerHTML = state.players.map((p) => `
    <li><span style="font-size:1.4rem">${p.emoji}</span> ${esc(p.name)}${p.id === playerId ? ' <span class="muted">(toi)</span>' : ''}
    ${p.id === state.hostId ? '<span class="tag">HÔTE</span>' : ''}</li>`).join('');
  $('#btn-start').classList.toggle('hidden', !isHost());
  $('#btn-start').disabled = state.players.length < 2;
  $('#btn-start').textContent = state.players.length < 2 ? 'Il faut au moins 2 joueurs' : `Lancer la partie (${state.players.length} joueurs)`;
  $('#lobby-wait').classList.toggle('hidden', isHost());
}

// ---------- Plateau ----------
function gridPos(i) {
  if (i <= 10) return { r: 11, c: 11 - i };
  if (i <= 20) return { r: 11 - (i - 10), c: 1 };
  if (i <= 30) return { r: 1, c: 1 + (i - 20) };
  return { r: 1 + (i - 30), c: 11 };
}
const ICONS = { start: '🏁', jail: '🚔', parking: '🅿️', gotojail: '👮', chance: '❓', community: '🍻', tax: '💸', station: '🚉', utility: '🧊' };

function buildBoard() {
  const board = $('#board');
  board.querySelectorAll('.cell').forEach((c) => c.remove());
  for (const cell of BOARD) {
    const { r, c } = gridPos(cell.index);
    const el = document.createElement('div');
    const corner = [0, 10, 20, 30].includes(cell.index);
    el.className = `cell ${corner ? 'corner' : ''} ${['chance', 'community', 'tax'].includes(cell.type) ? 'special' : ''}`;
    el.style.gridRow = r;
    el.style.gridColumn = c;
    el.dataset.i = cell.index;
    const ico = cell.type === 'street' ? DRINKS[cell.drink].emoji : (cell.type === 'utility' && cell.index === 28 ? '🍾' : ICONS[cell.type]);
    el.innerHTML = `
      ${cell.color && cell.type === 'street' ? `<div class="strip" style="background:${cell.color}"></div>` : ''}
      ${!corner ? `<div class="name">${esc(cell.name)}</div>` : ''}
      <div class="ico">${ico}</div>
      <div class="owner"></div>
      <div class="pawns"></div>`;
    el.addEventListener('click', () => showCellInfo(cell.index));
    board.appendChild(el);
  }
}

function rentText(cell) {
  if (cell.type === 'street') return `Loyer : ${fmt(cell.drink, cell.sips)} (x2 avec tout le groupe). Achat : boire 1 loyer.`;
  if (cell.type === 'station') return 'Loyer : 1 gorgée de bière 🍺 par gare possédée. Achat : 1 gorgée.';
  if (cell.type === 'utility') return 'Loyer : 1 dé de gorgées de rosé 🍷 (2 dés avec les 2 compagnies). Achat : 1 gorgée.';
  if (cell.type === 'tax') return `${fmt(cell.drink, cell.sips)} versées dans la cagnotte.`;
  return {
    start: 'Quand tu passes ici, tu distribues 2 gorgées de bière.',
    jail: 'Sortie : faire un double, payer 1 gorgée de vodka ou utiliser une carte. Au 3e échec : 1 gorgée de vodka et tu sors.',
    parking: 'Celui qui tombe ici boit toute la cagnotte.',
    gotojail: '1 gorgée de bière, puis direct en prison.',
    chance: 'Pioche une carte Chance.',
    community: 'Pioche une carte Tournée Générale.',
  }[cell.type] || '';
}

function showCellInfo(i) {
  const cell = BOARD[i];
  const ownerId = state?.owners?.[i];
  const owner = ownerId && playerById(ownerId);
  const here = state?.players.filter((p) => p.pos === i) || [];
  const box = $('#cell-info');
  box.innerHTML = `
    ${cell.type === 'street' ? `<div class="strip" style="background:${cell.color}"></div>` : ''}
    <strong>${esc(cell.name)}</strong>
    <span>${rentText(cell)}</span>
    ${owner ? `<span>Propriétaire : ${owner.emoji} ${esc(owner.name)}</span>` : ''}
    ${here.length ? `<span>Ici : ${here.map((p) => p.emoji + ' ' + esc(p.name)).join(', ')}</span>` : ''}
    <button class="btn small" style="margin-top:auto">Fermer</button>`;
  box.classList.remove('hidden');
  box.querySelector('button').onclick = () => box.classList.add('hidden');
}

function renderBoard() {
  for (const el of document.querySelectorAll('.cell')) {
    const i = Number(el.dataset.i);
    const ownerId = state.owners[i];
    el.querySelector('.owner').textContent = ownerId ? playerById(ownerId)?.emoji || '' : '';
    const ps = state.players.filter((p) => p.pos === i);
    el.querySelector('.pawns').innerHTML = ps.map((p) => `<span title="${esc(p.name)}">${p.emoji}</span>`).join('');
    el.classList.toggle('here', state.status === 'playing' && playerById(state.currentId)?.pos === i);
  }
}

// ---------- Centre : tour, dés, actions ----------
const DIE_FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function renderDice() {
  const d = state.lastDice;
  const key = d ? `${d.join('-')}-${state.log.length}` : '';
  $('#dice').innerHTML = d ? d.map((v) => `<div class="die ${key !== lastDiceKey ? 'roll' : ''}">${DIE_FACES[v]}</div>`).join('') : '';
  if (d && key !== lastDiceKey && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(60);
  lastDiceKey = key;
}

function btn(label, action, cls = '') {
  return `<button class="btn ${cls}" data-action="${action}">${label}</button>`;
}

function renderActions() {
  const panel = $('#action-panel');
  const cur = playerById(state.currentId);

  if (state.status === 'ended') {
    const ranked = [...state.players].map((p) => ({
      p, props: Object.values(state.owners).filter((o) => o === p.id).length,
      total: p.sips.biere + p.sips.rose + p.sips.vodka,
    })).sort((a, b) => b.props - a.props || a.total - b.total);
    $('#turn-banner').innerHTML = '🏆 Partie terminée';
    panel.innerHTML = `<ol class="ranking">${ranked.map(({ p, props, total }, i) =>
      `<li>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${p.emoji} ${esc(p.name)} : ${props} propriété${props > 1 ? 's' : ''}, ${total} gorgées bues</li>`).join('')}</ol>
      <button class="btn primary" id="btn-new">Nouvelle partie</button>`;
    $('#btn-new').onclick = () => $('#btn-leave').click();
    return;
  }

  const mine = isMyTurn();
  $('#turn-banner').innerHTML = mine ? '<span class="you">🎯 À toi de jouer !</span>' : `Au tour de ${cur.emoji} ${esc(cur.name)}${cur.connected ? '' : ' <span class="muted">(déconnecté)</span>'}`;

  const p = state.pending;
  let html = '';

  if (state.phase === 'roll') {
    if (mine) {
      if (cur.inJail) {
        html += '<p>🚔 Tu es en prison. Fais un double pour sortir, ou :</p>';
        html += `<div class="row">${btn('Caution : 1 🥃', 'payBail')}${cur.jailCards ? btn('🗝️ Carte', 'useJailCard') : ''}</div>`;
      }
      html += btn('🎲 Lancer les dés', 'roll', 'primary big');
    } else {
      html += `<p class="muted">${esc(cur.name)} va lancer les dés…</p>`;
    }
  } else if (state.phase === 'pending' && p) {
    const cell = p.index != null ? BOARD[p.index] : null;
    if (p.type === 'buy') {
      html += `<div class="card"><span class="deck">À vendre</span>${esc(cell.name)}<br>Prix : ${fmt(p.drink, p.n)}</div>`;
      html += mine ? `<div class="row">${btn('Acheter', 'buy', 'ok')}${btn('Passer', 'decline')}</div>` : `<p class="muted">${esc(cur.name)} réfléchit…</p>`;
    } else if (p.type === 'rent') {
      html += `<div class="big-drink">${cur.emoji} ${esc(cur.name)} boit ${fmt(p.drink, p.n)}</div><p>Loyer de « ${esc(cell.name)} » pour ${esc(p.ownerName)}${esc(p.note || '')}</p>`;
      if (mine) html += btn("C'est bu ! 🍻", 'ack', 'primary');
    } else if (p.type === 'gotojail') {
      html += `<div class="big-drink">👮 Allez en prison !</div><p>${esc(cur.name)} boit ${fmt('biere', 1)} avant d'y aller.</p>`;
      if (mine) html += btn("C'est bu, j'y vais", 'ack', 'primary');
    } else if (p.type === 'pot') {
      const parts = Object.entries(p.pot).filter(([, n]) => n > 0).map(([d, n]) => fmt(d, n)).join(' + ');
      html += `<div class="big-drink">🅿️ Jackpot !</div><p>${esc(cur.name)} vide la cagnotte : ${parts}</p>`;
      if (mine) html += btn("C'est bu ! 🍻", 'ack', 'primary');
    } else if (p.type === 'card') {
      html += `<div class="card"><span class="deck">${p.deck === 'chance' ? 'Chance' : 'Tournée Générale'}</span>${esc(p.text)}</div>`;
      if (mine) html += btn('OK, fait !', 'ack', 'primary');
    }
  } else if (state.phase === 'end') {
    if (mine) html += btn(state.rolledDouble && !cur.inJail ? '🎲 Double ! Rejouer' : 'Fin du tour ➡️', 'endTurn', 'primary big');
    else html += `<p class="muted">${esc(cur.name)} termine son tour…</p>`;
  }

  if (isHost() && !mine && !cur.connected) html += btn(`⏭️ Passer le tour de ${esc(cur.name)}`, 'skip', 'small');
  panel.innerHTML = html;
}

$('#action-panel').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action]');
  if (!b) return;
  b.disabled = true;
  socket.emit('action', b.dataset.action, (res) => { if (res?.error) { toast(res.error); b.disabled = false; } });
});

// ---------- Panneaux ----------
function renderPot() {
  const parts = Object.entries(state.pot).filter(([, n]) => n > 0).map(([d, n]) => `${n}${DRINKS[d].emoji}`);
  $('#pot').textContent = `🅿️ Cagnotte : ${parts.length ? parts.join(' ') : 'vide'}`;
}

function renderPlayers() {
  $('#players').innerHTML = state.players.map((p) => {
    const props = Object.values(state.owners).filter((o) => o === p.id).length;
    return `<li class="${p.id === state.currentId ? 'active' : ''} ${p.connected ? '' : 'off'}">
      <span class="pe">${p.emoji}</span>
      <span class="nm">${esc(p.name)}${p.id === playerId ? ' (toi)' : ''}${p.inJail ? ' 🚔' : ''}${p.jailCards ? ' 🗝️' : ''}</span>
      <span class="props">🏠 ${props}</span>
      <span class="sips">🍺 ${p.sips.biere} · 🍷 ${p.sips.rose} · 🥃 ${p.sips.vodka}</span>
    </li>`;
  }).join('');
}

function renderLog() {
  $('#log').innerHTML = [...state.log].reverse().map((l) => `<li>${esc(l.msg)}</li>`).join('');
}

// ---------- Menu ----------
$('#btn-menu').addEventListener('click', () => $('#host-menu').classList.toggle('hidden'));
$('#btn-skip').addEventListener('click', () => {
  socket.emit('action', 'skip', (res) => res?.error && toast(res.error));
  $('#host-menu').classList.add('hidden');
});
$('#btn-end').addEventListener('click', () => {
  if (!confirm('Terminer la partie pour tout le monde ?')) return;
  socket.emit('action', 'endGame', (res) => res?.error && toast(res.error));
  $('#host-menu').classList.add('hidden');
});

// ---------- Rendu global ----------
function render() {
  if (!BOARD.length) return;
  if (!state || !me()) { show('home'); return; }
  if (state.status === 'lobby') { show('lobby'); renderLobby(); return; }
  show('game');
  $('#menu-code').textContent = state.code;
  document.querySelectorAll('.host-only').forEach((el) => el.classList.toggle('hidden', !isHost()));
  renderBoard();
  renderDice();
  renderActions();
  renderPot();
  renderPlayers();
  renderLog();
}

socket.on('state', (s) => { state = s; render(); });

// Reconnexion automatique (rechargement de page, téléphone en veille…)
socket.on('connect', () => {
  const code = store.get('dk_code');
  const name = store.get('dk_name');
  if (code && name) {
    socket.emit('join', { playerId, name, emoji: myEmoji, code }, (res) => {
      if (res?.error) { store.del('dk_code'); show('home'); }
    });
  }
});

// ---------- Démarrage ----------
(async function init() {
  const res = await fetch('/api/board');
  ({ board: BOARD, drinks: DRINKS, pawns: PAWNS } = await res.json());
  if (!PAWNS.includes(myEmoji)) myEmoji = PAWNS[0];
  $('#in-name').value = store.get('dk_name') || '';
  const urlCode = new URLSearchParams(location.search).get('code');
  if (urlCode) $('#in-code').value = urlCode.toUpperCase();
  renderPawnPicker();
  buildBoard();
  render();
})();
