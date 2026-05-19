// ============================================================
// script.js — Fun with Suga | Main Game Logic
// ============================================================

import {
  db, ref, set, get, push, update, remove,
  onValue, onChildAdded, off, serverTimestamp, onDisconnect
} from './firebase.js';

// ============================================================
// WORD LIST — random funny/easy words for guessing
// ============================================================
const WORDS = [
  'pizza','banana','elephant','guitar','rainbow','spaceship','dragon','hamburger',
  'penguin','volcano','butterfly','cactus','dolphin','tornado','astronaut','lemon',
  'snowman','robot','pirate','wizard','unicorn','broccoli','camera','octopus','crown',
  'lightning','popcorn','castle','sword','cupcake','alien','treasure','mustache',
  'trampoline','flamingo','saxophone','telescope','avocado','coconut','pretzel',
  'caterpillar','parachute','submarine','fireworks','diamond','sandcastle','jellyfish',
  'helicopter','pineapple','sunflower'
];

// ============================================================
// AVATAR COLORS — cycling palette for player chips
// ============================================================
const AVATAR_COLORS = ['av-0','av-1','av-2','av-3','av-4'];

// ============================================================
// GAME STATE — single source of truth for local state
// ============================================================
let state = {
  username:      '',
  roomCode:      '',
  isHost:        false,
  myPlayerId:    '',
  currentDrawer: '',
  currentWord:   '',
  wordHint:      '',
  hasGuessed:    false,
  timerInterval: null,
  timerSeconds:  60,
  roundNumber:   1,
  totalRounds:   3,
  gameActive:    false,
  isDrawing:     false,
  brushColor:    '#ffffff',
  brushSize:     6,
  tool:          'brush',   // 'brush' | 'eraser'
  isMouseDown:   false,
  lastX: 0, lastY: 0,
  fbListeners:   []          // store listener refs for cleanup
};

// ============================================================
// SOUND EFFECTS — Web Audio API (no files needed)
// ============================================================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}

function playBeep(freq = 440, type = 'sine', duration = 0.12, vol = 0.3) {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = freq;
    osc.type = type;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch(e) {}
}

const sounds = {
  click:   () => playBeep(600, 'sine', 0.08, 0.2),
  correct: () => {
    playBeep(520, 'sine', 0.12, 0.3);
    setTimeout(() => playBeep(660, 'sine', 0.15, 0.35), 120);
    setTimeout(() => playBeep(780, 'sine', 0.18, 0.4), 240);
  },
  tick:    () => playBeep(880, 'square', 0.05, 0.15),
  victory: () => {
    [523,659,784,1047].forEach((f,i) => setTimeout(() => playBeep(f,'sine',0.3,0.4), i*150));
  },
  join:    () => playBeep(440, 'sine', 0.15, 0.25)
};

// ============================================================
// DOM REFS — grab all elements once
// ============================================================
const $  = id => document.getElementById(id);
const $$ = q  => document.querySelector(q);

const screens = {
  loading: $('loading-screen'),
  landing: $('landing-screen'),
  lobby:   $('lobby-screen'),
  game:    $('game-screen')
};

// ============================================================
// SCREEN NAVIGATION
// ============================================================
function showScreen(name) {
  Object.entries(screens).forEach(([k, el]) => {
    el.classList.toggle('active', k === name);
  });
}

// ============================================================
// TOAST NOTIFICATION
// ============================================================
let toastTimer = null;
function showToast(msg, duration = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.classList.add('hidden'), 400);
  }, duration);
}

// ============================================================
// UTILS
// ============================================================
function randomCode(len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function getAvatarClass(idx) {
  return AVATAR_COLORS[idx % AVATAR_COLORS.length];
}

function buildHint(word) {
  return word.split('').map(c => c === ' ' ? ' ' : '_').join(' ');
}

function revealHint(word, guessText) {
  // Progressive reveal — reveal letters that match
  return word.split('').map((c, i) =>
    guessText.length > 0 && guessText[i] === c ? c : '_'
  ).join(' ');
}

// ============================================================
// FIREBASE HELPER — register listener and remember it
// ============================================================

function fbOn(fbRef, callback) {
  const unsub = onValue(fbRef, callback);

  state.fbListeners.push(unsub);

  return unsub;
}

function cleanupListeners() {
  state.fbListeners.forEach(unsub => { try { unsub(); } catch(e){} });
  state.fbListeners = [];
}

// ============================================================
// LANDING PAGE — init username + button handlers
// ============================================================
function initLanding() {
  // Restore username from sessionStorage if available
  const saved = sessionStorage.getItem('suga_username');
  if (saved) $('username-input').value = saved;

  $('create-room-btn').addEventListener('click', () => {
    sounds.click();
    handleCreateRoom();
  });

  $('join-room-btn').addEventListener('click', () => {
    sounds.click();
    openJoinModal();
  });
}

// ============================================================
// CREATE ROOM
// ============================================================
async function handleCreateRoom() {
  const username = $('username-input').value.trim();
  if (!username) { showToast('⚠️ Please enter a nickname!'); return; }
  sessionStorage.setItem('suga_username', username);

  const roomCode = randomCode();
  state.username   = username;
  state.roomCode   = roomCode;
  state.isHost     = true;
  state.myPlayerId = push(ref(db, 'rooms/' + roomCode + '/players')).key;

  await joinRoom(roomCode, username, true);
}

// ============================================================
// JOIN ROOM MODAL
// ============================================================
function openJoinModal() {
  $('join-modal').classList.remove('hidden');
  $('room-code-input').value = '';
  $('room-code-input').focus();
}
function closeJoinModal() { $('join-modal').classList.add('hidden'); }

$('join-confirm-btn').addEventListener('click', async () => {
  sounds.click();
  const code = $('room-code-input').value.trim().toUpperCase();
  const username = $('username-input').value.trim();

  if (!username) { showToast('⚠️ Please enter a nickname first!'); return; }
  if (!code || code.length < 4) { showToast('⚠️ Enter a valid room code!'); return; }

  sessionStorage.setItem('suga_username', username);
  state.username = username;
  state.roomCode = code;
  state.isHost   = false;

  // Check room exists
  const snap = await get(ref(db, 'rooms/' + code));
  if (!snap.exists()) { showToast('❌ Room not found!'); return; }

  const players = snap.val().players || {};
  const pCount  = Object.keys(players).length;
  if (pCount >= 5) { showToast('❌ Room is full (max 5 players)!'); return; }

  // Check for duplicate username
  const names = Object.values(players).map(p => p.username);
  if (names.includes(username)) {
    showToast('⚠️ Username taken in this room!'); return;
  }

  state.myPlayerId = push(ref(db, 'rooms/' + code + '/players')).key;
  await joinRoom(code, username, false);
  closeJoinModal();
});

$('join-cancel-btn').addEventListener('click', () => { sounds.click(); closeJoinModal(); });

// ============================================================
// JOIN ROOM (shared logic for create + join)
// ============================================================
async function joinRoom(roomCode, username, isHost) {
  const playerRef = ref(db, `rooms/${roomCode}/players/${state.myPlayerId}`);

  await set(playerRef, {
    username,
    isHost,
    score: 0,
    joinedAt: serverTimestamp()
  });

  // Auto-remove player on disconnect
  onDisconnect(playerRef).remove();

  // If host, initialize room structure
  if (isHost) {
    await set(ref(db, `rooms/${roomCode}/meta`), {
      status: 'lobby',
      createdAt: serverTimestamp(),
      round: 1,
      totalRounds: 3
    });
  }

  showScreen('lobby');
  initLobby(roomCode);
}

// ============================================================
// LOBBY
// ============================================================
function initLobby(roomCode) {
  $('room-code-display').textContent = roomCode;

  // Copy code to clipboard
  $('copy-code-btn').addEventListener('click', () => {
    sounds.click();
    navigator.clipboard.writeText(roomCode).then(() => showToast('📋 Code copied!'));
  });

  // Listen to players list
  fbOn(ref(db, `rooms/${roomCode}/players`), (snap) => {
    const players = snap.val() || {};
    renderLobbyPlayers(players);
  });

  // Host controls
  const isHost = state.isHost;
  $('host-note').textContent = isHost
    ? '✅ You are the host — press Start when everyone is ready!'
    : '⏳ Waiting for the host to start the game…';

  $('start-game-btn').classList.toggle('hidden', !isHost);

  if (isHost) {
    $('start-game-btn').addEventListener('click', () => {
      sounds.click();
      startGame(roomCode);
    });
  }

  $('leave-lobby-btn').addEventListener('click', () => {
    sounds.click();
    leaveRoom(roomCode);
  });

  // Listen for game start
  fbOn(ref(db, `rooms/${roomCode}/meta`), (snap) => {
    const meta = snap.val();
    if (meta && meta.status === 'playing') {
      cleanupListeners();
      enterGameScreen(roomCode);
    }
  });

  // System message
  sendSystemMessage(roomCode, `🎉 ${state.username} joined the room!`);
  sounds.join();
}

function renderLobbyPlayers(players) {
  const list = $('lobby-players');
  list.innerHTML = '';
  Object.entries(players).forEach(([id, p], idx) => {
    const chip = document.createElement('div');
    chip.className = 'player-chip';
    chip.innerHTML = `
      <div class="player-avatar ${getAvatarClass(idx)}">${p.username.charAt(0).toUpperCase()}</div>
      <span>${p.username}</span>
      ${p.isHost ? '<span title="Host">👑</span>' : ''}
    `;
    list.appendChild(chip);
  });
}

async function leaveRoom(roomCode) {
  await remove(ref(db, `rooms/${roomCode}/players/${state.myPlayerId}`));
  cleanupListeners();
  showScreen('landing');
}

// ============================================================
// START GAME (host only)
// ============================================================
async function startGame(roomCode) {
  const snap = await get(ref(db, `rooms/${roomCode}/players`));
  const players = snap.val() || {};
  const playerIds = Object.keys(players);

  if (playerIds.length < 2) {
    showToast('⚠️ Need at least 2 players to start!'); return;
  }

  await update(ref(db, `rooms/${roomCode}/meta`), {
    status: 'playing',
    round: 1,
    totalRounds: 3,
    playerOrder: playerIds,
    drawerIndex: 0
  });

  await kickOffRound(roomCode, players, playerIds, 0, 1);
}

// ============================================================
// ENTER GAME SCREEN
// ============================================================
function enterGameScreen(roomCode) {
  showScreen('game');
  initCanvas();
  listenGameState(roomCode);
  listenChat(roomCode);
  listenScores(roomCode);
}

// ============================================================
// LISTEN TO GAME STATE (meta + drawing + timer)
// ============================================================
function listenGameState(roomCode) {
  // Meta changes
  fbOn(ref(db, `rooms/${roomCode}/meta`), (snap) => {
    const meta = snap.val();
    if (!meta) return;

    $('round-num').textContent    = meta.round || 1;
    $('total-rounds').textContent = meta.totalRounds || 3;
    state.roundNumber  = meta.round || 1;
    state.totalRounds  = meta.totalRounds || 3;
    state.currentDrawer = meta.currentDrawer || '';

    const amDrawer = state.currentDrawer === state.myPlayerId;
    state.isDrawing = amDrawer;
    $('drawing-tools').classList.toggle('hidden', !amDrawer);
    $('drawing-status').classList.toggle('hidden', !amDrawer);
    $('chat-input').disabled = amDrawer;
    $('send-btn').disabled   = amDrawer;

    if (meta.currentWord && amDrawer) {
      state.currentWord = meta.currentWord;
      $('word-hint-display').textContent = meta.currentWord;
    } else if (meta.wordHint) {
      $('word-hint-display').textContent = meta.wordHint;
    }

    state.hasGuessed = false;
  });

  // Timer
  fbOn(ref(db, `rooms/${roomCode}/timer`), (snap) => {
    const t = snap.val();
    if (t !== null && t !== undefined) updateTimerDisplay(t);
  });

  // Drawing strokes
  fbOn(ref(db, `rooms/${roomCode}/drawing`), (snap) => {
    const data = snap.val();
    if (!data) { clearCanvas(); return; }
    // Redraw all strokes
    redrawStrokes(data);
  });
}

// ============================================================
// LISTEN TO CHAT
// ============================================================
function listenChat(roomCode) {
  onChildAdded(ref(db, `rooms/${roomCode}/messages`), (snap) => {
    const msg = snap.val();
    if (msg) appendChat(msg);
  });
}

// ============================================================
// LISTEN TO SCORES
// ============================================================
function listenScores(roomCode) {
  fbOn(ref(db, `rooms/${roomCode}/players`), (snap) => {
    const players = snap.val() || {};
    renderScoreboard(players);
  });
}

// ============================================================
// CHAT — append message to chat box
// ============================================================
function appendChat(msg) {
  const box = $('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${msg.type || 'normal'}`;

  if (msg.type === 'system') {
    div.textContent = msg.text;
  } else {
    div.innerHTML = `<span class="author" style="color:${msg.color||'#00cfff'}">${msg.author}:</span> ${msg.text}`;
  }

  box.appendChild(div);
  box.scrollTop = box.scrollHeight;

  if (msg.type === 'correct') sounds.correct();
}

function sendSystemMessage(roomCode, text) {
  push(ref(db, `rooms/${roomCode}/messages`), {
    type: 'system',
    text,
    timestamp: serverTimestamp()
  });
}

// ============================================================
// CHAT INPUT — send guess or message
// ============================================================
function initChat(roomCode) {
  const sendMsg = () => {
    sounds.click();
    const input = $('chat-input');
    const text  = input.value.trim();
    if (!text || state.isDrawing || state.hasGuessed) return;
    input.value = '';

    const color = avatarColor(state.myPlayerId);

    // Check if correct guess
    if (
      state.currentWord &&
      text.toLowerCase() === state.currentWord.toLowerCase()
    ) {
      handleCorrectGuess(roomCode, text, color);
    } else {
      push(ref(db, `rooms/${roomCode}/messages`), {
        type:   'normal',
        author: state.username,
        text,
        color,
        timestamp: serverTimestamp()
      });
    }
  };

  $('send-btn').addEventListener('click', sendMsg);
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendMsg();
  });

  // Emoji reactions
  document.querySelectorAll('.emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sounds.click();
      const emoji = btn.dataset.emoji;
      push(ref(db, `rooms/${roomCode}/messages`), {
        type:   'normal',
        author: state.username,
        text:   emoji,
        color:  avatarColor(state.myPlayerId),
        timestamp: serverTimestamp()
      });
    });
  });
}

function avatarColor(id) {
  const palette = ['#00cfff','#ff3eae','#ffe048','#00ffb3','#a855f7'];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}

// ============================================================
// CORRECT GUESS
// ============================================================
async function handleCorrectGuess(roomCode, text, color) {
  state.hasGuessed = true;

  push(ref(db, `rooms/${roomCode}/messages`), {
    type:   'correct',
    author: state.username,
    text:   `✅ guessed the word!`,
    color,
    timestamp: serverTimestamp()
  });

  // Award points based on remaining timer
  const pts = Math.max(10, state.timerSeconds * 2);
  const scoreRef = ref(db, `rooms/${roomCode}/players/${state.myPlayerId}/score`);
  const snap = await get(scoreRef);
  const current = snap.val() || 0;
  await set(scoreRef, current + pts);

  // Also give drawer some points
  if (state.currentDrawer) {
    const drawerRef = ref(db, `rooms/${roomCode}/players/${state.currentDrawer}/score`);
    const dSnap = await get(drawerRef);
    const dCurrent = dSnap.val() || 0;
    await set(drawerRef, dCurrent + 15);
  }

  sounds.correct();
  showToast(`🎉 +${pts} points!`);
}

// ============================================================
// SCOREBOARD RENDER
// ============================================================
function renderScoreboard(players) {
  const list = $('scoreboard');
  list.innerHTML = '';
  const sorted = Object.entries(players).sort((a,b) => (b[1].score||0) - (a[1].score||0));
  const ranks  = ['🥇','🥈','🥉','4️⃣','5️⃣'];
  sorted.forEach(([id, p], idx) => {
    const row = document.createElement('div');
    row.className = `score-row${id === state.myPlayerId ? ' me' : ''}`;
    row.innerHTML = `
      <span class="rank-badge">${ranks[idx]||''}</span>
      <div class="player-avatar ${getAvatarClass(idx)} sm">${p.username.charAt(0).toUpperCase()}</div>
      <span>${p.username}</span>
      <span class="score-pts">${p.score||0}</span>
    `;
    list.appendChild(row);
  });
}

// ============================================================
// ROUND MANAGEMENT (host only)
// ============================================================
async function kickOffRound(roomCode, players, playerIds, drawerIdx, roundNum) {
  if (roundNum > state.totalRounds) {
    endGame(roomCode);
    return;
  }

  const word      = WORDS[Math.floor(Math.random() * WORDS.length)];
  const drawerId  = playerIds[drawerIdx % playerIds.length];
  const wordHint  = buildHint(word);

  // Clear drawing
  await remove(ref(db, `rooms/${roomCode}/drawing`));

  await update(ref(db, `rooms/${roomCode}/meta`), {
    currentDrawer: drawerId,
    currentWord:   word,
    wordHint,
    round: roundNum,
    status: 'playing'
  });

  await set(ref(db, `rooms/${roomCode}/timer`), 60);

  const drawerName = players[drawerId]?.username || 'Someone';
  sendSystemMessage(roomCode, `🎨 Round ${roundNum} started! ${drawerName} is drawing…`);

  // Start countdown on host side
  runTimer(roomCode, players, playerIds, drawerIdx, roundNum, 60);
}

// ============================================================
// TIMER (host manages countdown)
// ============================================================
function runTimer(roomCode, players, playerIds, drawerIdx, roundNum, seconds) {
  clearInterval(state.timerInterval);
  let t = seconds;

  state.timerInterval = setInterval(async () => {
    t--;
    await set(ref(db, `rooms/${roomCode}/timer`), t);

    if (t <= 10) sounds.tick();

    if (t <= 0) {
      clearInterval(state.timerInterval);
      sendSystemMessage(roomCode, `⏰ Time's up! The word was "${await getWord(roomCode)}"`);

      // Fetch fresh player data before next round
      const snap = await get(ref(db, `rooms/${roomCode}/players`));
      const freshPlayers = snap.val() || {};
      const freshIds     = Object.keys(freshPlayers);

      setTimeout(() => {
        kickOffRound(roomCode, freshPlayers, freshIds, drawerIdx + 1, roundNum + 1);
      }, 3000);
    }
  }, 1000);
}

async function getWord(roomCode) {
  const snap = await get(ref(db, `rooms/${roomCode}/meta/currentWord`));
  return snap.val() || '???';
}

// ============================================================
// TIMER DISPLAY UPDATE (all clients)
// ============================================================
function updateTimerDisplay(t) {
  state.timerSeconds = t;
  $('timer-display').textContent = t;
  const circle = $$('.timer-circle');
  circle.classList.toggle('urgent', t <= 10);
}

// ============================================================
// END GAME
// ============================================================
async function endGame(roomCode) {
  clearInterval(state.timerInterval);
  await update(ref(db, `rooms/${roomCode}/meta`), { status: 'ended' });

  const snap    = await get(ref(db, `rooms/${roomCode}/players`));
  const players = snap.val() || {};
  showWinner(players);
  sounds.victory();
}

// ============================================================
// WINNER OVERLAY
// ============================================================
function showWinner(players) {
  const sorted = Object.entries(players).sort((a,b) => (b[1].score||0) - (a[1].score||0));
  const [winnerId, winner] = sorted[0] || ['?', { username: '?', score: 0 }];

  $('winner-title').textContent = '🎉 Game Over!';
  $('winner-name').textContent  = `🏆 ${winner.username} wins!`;

  const fs = $('final-scores');
  fs.innerHTML = '';
  const ranks = ['🥇','🥈','🥉','4️⃣','5️⃣'];
  sorted.forEach(([id, p], i) => {
    const row = document.createElement('div');
    row.className = 'final-score-row';
    row.innerHTML = `<span>${ranks[i]||''} ${p.username}</span><span>${p.score||0} pts</span>`;
    fs.appendChild(row);
  });

  spawnConfetti();
  $('winner-overlay').classList.remove('hidden');

  $('play-again-btn').onclick = () => {
    sounds.click();
    $('winner-overlay').classList.add('hidden');
    if (state.isHost) startGame(state.roomCode);
    else showToast('⏳ Waiting for host to restart…');
  };

  $('exit-btn').onclick = () => {
    sounds.click();
    $('winner-overlay').classList.add('hidden');
    leaveRoom(state.roomCode);
    showScreen('landing');
  };
}

// ============================================================
// CONFETTI
// ============================================================
function spawnConfetti() {
  const wrap   = $('confetti-wrap');
  wrap.innerHTML = '';
  const colors = ['#ff3eae','#00cfff','#ffe048','#00ffb3','#a855f7','#ff6b6b'];

  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    const color = colors[Math.floor(Math.random() * colors.length)];
    const left  = Math.random() * 100;
    const delay = Math.random() * 1.5;
    const dur   = 1.5 + Math.random() * 1.5;
    piece.style.cssText = `
      left:${left}%;
      background:${color};
      animation-duration:${dur}s;
      animation-delay:${delay}s;
      width:${6+Math.random()*8}px;
      height:${6+Math.random()*8}px;
      border-radius:${Math.random() > 0.5 ? '50%' : '2px'};
    `;
    wrap.appendChild(piece);
  }
}

// ============================================================
// CANVAS — Drawing engine
// ============================================================
let canvas, ctx, strokeBuffer = [];

function initCanvas() {
  canvas = $('drawing-canvas');
  ctx    = canvas.getContext('2d');

  // Size canvas to its container
  function resizeCanvas() {
    const wrap = canvas.parentElement;
    const size = Math.min(wrap.clientWidth - 12, wrap.clientHeight - 12, 600);
    canvas.width  = size;
    canvas.height = size;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Mouse events
  canvas.addEventListener('mousedown',  onPointerDown);
  canvas.addEventListener('mousemove',  onPointerMove);
  canvas.addEventListener('mouseup',    onPointerUp);
  canvas.addEventListener('mouseleave', onPointerUp);

  // Touch events
  canvas.addEventListener('touchstart', e => { e.preventDefault(); onPointerDown(e.touches[0]); }, { passive: false });
  canvas.addEventListener('touchmove',  e => { e.preventDefault(); onPointerMove(e.touches[0]); }, { passive: false });
  canvas.addEventListener('touchend',   e => { e.preventDefault(); onPointerUp(); }, { passive: false });

  // Tool buttons
  $('brush-btn').addEventListener('click', () => {
    sounds.click();
    state.tool = 'brush';
    $('brush-btn').classList.add('active');
    $('eraser-btn').classList.remove('active');
    canvas.style.cursor = 'crosshair';
  });

  $('eraser-btn').addEventListener('click', () => {
    sounds.click();
    state.tool = 'eraser';
    $('eraser-btn').classList.add('active');
    $('brush-btn').classList.remove('active');
    canvas.style.cursor = 'cell';
  });

  $('color-picker').addEventListener('input', e => {
    state.brushColor = e.target.value;
    state.tool = 'brush';
    $('brush-btn').classList.add('active');
    $('eraser-btn').classList.remove('active');
  });

  $('brush-size').addEventListener('input', e => {
    state.brushSize = parseInt(e.target.value);
  });

  $('clear-btn').addEventListener('click', async () => {
    sounds.click();
    if (!state.isDrawing) return;
    clearCanvas();
    await remove(ref(db, `rooms/${state.roomCode}/drawing`));
    sendSystemMessage(state.roomCode, `🗑️ ${state.username} cleared the canvas`);
  });

  // Init chat after canvas is ready
  initChat(state.roomCode);
}

// ── Canvas pointer helpers ───────────────────────────────
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width  / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: ((e.clientX || e.pageX) - rect.left) * scaleX,
    y: ((e.clientY || e.pageY) - rect.top)  * scaleY
  };
}

function onPointerDown(e) {
  if (!state.isDrawing) return;
  state.isMouseDown = true;
  const pos = getPos(e);
  state.lastX = pos.x;
  state.lastY = pos.y;

  // Dot on click
  drawDot(pos.x, pos.y);
  pushStroke({ type: 'dot', x: pos.x, y: pos.y, color: strokeColor(), size: state.brushSize });
}

function onPointerMove(e) {
  if (!state.isDrawing || !state.isMouseDown) return;
  const pos = getPos(e);

  drawLine(state.lastX, state.lastY, pos.x, pos.y);
  pushStroke({ type: 'line', x1: state.lastX, y1: state.lastY, x2: pos.x, y2: pos.y, color: strokeColor(), size: state.brushSize });

  state.lastX = pos.x;
  state.lastY = pos.y;
}

function onPointerUp() { state.isMouseDown = false; }

function strokeColor() {
  return state.tool === 'eraser' ? '#0f0f1e' : state.brushColor;
}

// ── Drawing primitives ───────────────────────────────────
function drawDot(x, y, color, size) {
  ctx.beginPath();
  ctx.arc(x, y, (size || state.brushSize) / 2, 0, Math.PI * 2);
  ctx.fillStyle = color || strokeColor();
  ctx.fill();
}

function drawLine(x1, y1, x2, y2, color, size) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color || strokeColor();
  ctx.lineWidth   = size || state.brushSize;
  ctx.lineCap     = 'round';
  ctx.lineJoin    = 'round';
  ctx.stroke();
}

function clearCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// ── Stroke buffer — batch-push to Firebase ──────────────
let pushTimer = null;
function pushStroke(stroke) {
  strokeBuffer.push(stroke);
  clearTimeout(pushTimer);
  pushTimer = setTimeout(flushStrokes, 50);
}

async function flushStrokes() {
  if (!strokeBuffer.length) return;
  const batch = strokeBuffer.splice(0);
  const strokesRef = ref(db, `rooms/${state.roomCode}/drawing`);
  const snap = await get(strokesRef);
  const existing = snap.val() || {};
  const nextIdx = Object.keys(existing).length;
  const update_map = {};
  batch.forEach((s, i) => { update_map[nextIdx + i] = s; });
  await update(strokesRef, update_map);
}

// ── Redraw all strokes received from Firebase ────────────
function redrawStrokes(data) {
  clearCanvas();
  const strokes = Object.values(data).sort((a,b) => 0); // already ordered by key
  strokes.forEach(s => {
    if (s.type === 'dot')  drawDot(s.x, s.y, s.color, s.size);
    if (s.type === 'line') drawLine(s.x1, s.y1, s.x2, s.y2, s.color, s.size);
  });
}

// ============================================================
// APP INIT — runs on page load
// ============================================================
async function init() {
  // Show loading for 2s then reveal landing
  setTimeout(() => {
    $('loading-screen').classList.remove('active');
    showScreen('landing');
    initLanding();
  }, 2200);

  // Handle page refresh — try to rejoin if session has room data
  const savedRoom = sessionStorage.getItem('suga_room');
  const savedUser = sessionStorage.getItem('suga_username');
  const savedId   = sessionStorage.getItem('suga_playerId');

  if (savedRoom && savedUser && savedId) {
    const snap = await get(ref(db, `rooms/${savedRoom}/players/${savedId}`));
    if (snap.exists()) {
      state.roomCode   = savedRoom;
      state.username   = savedUser;
      state.myPlayerId = savedId;
      // Rejoin logic — just go back to lobby
      setTimeout(() => {
        showScreen('lobby');
        initLobby(savedRoom);
      }, 2300);
    }
  }
}

// Save session data whenever state changes
function persistSession() {
  if (state.roomCode) {
    sessionStorage.setItem('suga_room',     state.roomCode);
    sessionStorage.setItem('suga_username', state.username);
    sessionStorage.setItem('suga_playerId', state.myPlayerId);
  }
}

// Wrap joinRoom to also persist
const _origJoin = joinRoom;
async function joinRoomWithPersist(roomCode, username, isHost) {
  await _origJoin(roomCode, username, isHost);
  persistSession();
}

// ── BOOTSTRAP ────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', init);
