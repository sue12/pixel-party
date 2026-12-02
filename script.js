let tasks = JSON.parse(localStorage.getItem('questline-tasks-v2') || 'null') || [];
let activeFilter = 'all';
let editingId = null;
let xp = Number(localStorage.getItem('questline-xp-v2') || 0);
let score = Number(localStorage.getItem('questline-score-v2') || 0);
let coins = Number(localStorage.getItem('questline-coins-v2') || 0);
let dailyState = JSON.parse(localStorage.getItem('questline-dailies-v2') || 'null');
let shopInventory = JSON.parse(localStorage.getItem('questline-shop-v2') || '{}') || {};
let equippedSkin = localStorage.getItem('questline-equipped-skin-v2') || 'classic';
const $ = (s) => document.querySelector(s);
const taskList = $('#task-list');
const audio = { context: null, master: null, musicGain: null, musicTimer: null, musicStep: 0, enabled: localStorage.getItem('questline-sound-v2') !== 'off' };
const DAILY_TEMPLATES = [
  { id: 'dot-sprint', type: 'pellet', title: 'Dot sprint', description: 'Collect 35 pellets during the arcade run.', target: 35, rewardXp: 150, rewardCoins: 45 },
  { id: 'ghost-hunt', type: 'ghost', title: 'Ghost hunt', description: 'Defeat two ghosts during a run.', target: 2, rewardXp: 200, rewardCoins: 60 },
  { id: 'power-play', type: 'power', title: 'Power play', description: 'Collect two power-ups during a run.', target: 2, rewardXp: 125, rewardCoins: 40 },
  { id: 'score-chaser', type: 'score', title: 'Score chaser', description: 'Earn 1,000 arcade points.', target: 1000, rewardXp: 175, rewardCoins: 55 },
  { id: 'survivor', type: 'survive', title: 'Survivor', description: 'Stay in the run for 60 seconds.', target: 60, rewardXp: 225, rewardCoins: 70 }
];
const SHOP_ITEMS = [
  { id: 'xp-cache', title: 'XP cache', description: 'Bank 100 XP immediately.', cost: 100 },
  { id: 'score-bank', title: 'Score bank', description: 'Add 500 points to your high score.', cost: 100 },
  { id: 'hunt-chip', title: 'Hunt chip', description: 'Start your next run in Hunt Mode.', cost: 150 }
];
const SKINS = [
  { id: 'classic', title: 'Classic Chomper', description: 'The original yellow arcade icon.', cost: 0, color: '#fff000', accent: '#ff4b6e', glow: '#fff000' },
  { id: 'hot-pink', title: 'Hot Pink', description: 'A bright pink skin with a golden spark.', cost: 250, color: '#ff4b6e', accent: '#fff000', glow: '#ff4b6e' },
  { id: 'ice-blue', title: 'Ice Blue', description: 'Cool cyan energy for the maze.', cost: 300, color: '#39a8ff', accent: '#ffffff', glow: '#39a8ff' },
  { id: 'toxic-green', title: 'Toxic Green', description: 'Radioactive green with a sharp edge.', cost: 350, color: '#69d66e', accent: '#fff000', glow: '#69d66e' },
  { id: 'royal-violet', title: 'Royal Violet', description: 'A rare violet finish for serious runs.', cost: 450, color: '#9c8cff', accent: '#ff82bd', glow: '#9c8cff' }
];

function ensureAudio() {
  if (!audio.enabled) return null;
  if (!audio.context) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    audio.context = new AudioContext();
    audio.master = audio.context.createGain();
    audio.master.gain.value = 0.14;
    audio.master.connect(audio.context.destination);
    audio.musicGain = audio.context.createGain();
    audio.musicGain.gain.value = 2.8;
    audio.musicGain.connect(audio.master);
  }
  if (audio.context.state === 'suspended') audio.context.resume();
  return audio.context;
}

function playTone(frequency, duration = 0.08, type = 'square', volume = 0.18, delay = 0, bus = 'master') {
  const context = ensureAudio();
  if (!context) return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(bus === 'music' ? audio.musicGain : audio.master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playNoise(duration = 0.03, volume = 0.04, delay = 0, bus = 'master') {
  const context = ensureAudio();
  if (!context) return;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const start = context.currentTime + delay;
  filter.type = 'highpass';
  filter.frequency.value = 900;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(bus === 'music' ? audio.musicGain : audio.master);
  source.start(start);
  source.stop(start + duration + 0.01);
}

function playSfx(name) {
  const patterns = {
    start: [[392, 0.08], [523, 0.08, 0.09], [784, 0.15, 0.18]],
    pellet: [[660, 0.045]],
    power: [[392, 0.07], [523, 0.07, 0.08], [784, 0.12, 0.16]],
    dash: [[330, 0.05], [660, 0.09, 0.06]],
    freeze: [[880, 0.16, 0, 'triangle'], [660, 0.16, 0.16, 'triangle']],
    double: [[523, 0.06], [784, 0.12, 0.07]],
    beast: [[220, 0.08], [330, 0.08, 0.08], [660, 0.16, 0.16]],
    ghost: [[880, 0.06], [1175, 0.14, 0.07]],
    death: [[392, 0.16, 0, 'sawtooth'], [330, 0.16, 0.16, 'sawtooth'], [220, 0.24, 0.32, 'sawtooth']],
    clear: [[523, 0.08], [659, 0.08, 0.09], [784, 0.08, 0.18], [1047, 0.2, 0.27]],
    task: [[784, 0.07], [988, 0.07, 0.08], [1175, 0.16, 0.16]]
  };
  (patterns[name] || []).forEach(([frequency, duration, delay = 0, type = 'square']) => playTone(frequency, duration, type, 0.16, delay));
}

function startMusic() {
  if (!audio.enabled || audio.musicTimer || !ensureAudio()) return;
  const lead = [523, 0, 659, 784, 0, 659, 523, 392, 440, 0, 523, 659, 0, 523, 440, 392, 523, 0, 659, 784, 0, 988, 784, 659, 587, 0, 523, 440, 392, 440, 523, 0];
  const bass = [131, 131, 196, 175, 147, 147, 220, 196];
  const arpeggio = [1047, 1319, 1568, 1319, 1175, 1480, 1760, 1480, 1047, 1319, 1568, 1319, 988, 1245, 1480, 1245];
  const chords = [[262, 330, 392], [220, 277, 330], [196, 247, 294], [220, 277, 349]];
  const tick = () => {
    if (!audio.enabled) return;
    const step = audio.musicStep % 32;
    const leadNote = lead[step];
    if (leadNote) playTone(leadNote, 0.105, 'square', 0.07, 0, 'music');
    if (step % 4 === 0) playTone(bass[Math.floor(step / 4)], 0.28, 'triangle', 0.07, 0, 'music');
    if (step % 8 === 0) chords[Math.floor(step / 8)].forEach((note, index) => playTone(note, 0.48, 'sine', 0.02, index * 0.01, 'music'));
    if (step % 2 === 0) playTone(arpeggio[Math.floor(step / 2)], 0.06, 'sawtooth', 0.022, 0, 'music');
    if (step % 4 === 0) playNoise(0.026, 0.024, 0, 'music');
    if (step % 4 === 2) playNoise(0.018, 0.012, 0, 'music');
    audio.musicStep += 1;
    audio.musicTimer = setTimeout(tick, 140);
  };
  tick();
}

function stopMusic() {
  if (audio.musicTimer) clearTimeout(audio.musicTimer);
  audio.musicTimer = null;
  audio.musicStep = 0;
}

function localDateKey(date = new Date()) { const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0'); return `${year}-${month}-${day}`; }
function ensureDailyState() {
  const today = localDateKey();
  if (!dailyState || dailyState.date !== today) {
    const seed = [...today].reduce((total, character) => total + character.charCodeAt(0), 0);
    dailyState = { date: today, challenges: Array.from({ length: 3 }, (_, index) => ({ ...DAILY_TEMPLATES[(seed + index) % DAILY_TEMPLATES.length], progress: 0, done: false })) };
    save();
  }
  dailyState.challenges.forEach(challenge => {
    const template = DAILY_TEMPLATES.find(item => item.id === challenge.id);
    if (template) { challenge.title = template.title; challenge.description = template.description; }
  });
  return dailyState;
}
function save() { localStorage.setItem('questline-tasks-v2', JSON.stringify(tasks)); localStorage.setItem('questline-xp-v2', xp); localStorage.setItem('questline-score-v2', score); localStorage.setItem('questline-coins-v2', coins); localStorage.setItem('questline-dailies-v2', JSON.stringify(dailyState)); localStorage.setItem('questline-shop-v2', JSON.stringify(shopInventory)); localStorage.setItem('questline-equipped-skin-v2', equippedSkin); }
function renderDailyChallenges() {
  const state = ensureDailyState();
  $('#daily-date').textContent = new Date(`${state.date}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });
  $('#daily-count').textContent = `${state.challenges.filter(challenge => challenge.done).length}/${state.challenges.length}`;
  $('#coin-stat').textContent = coins.toLocaleString();
  $('#daily-list').innerHTML = state.challenges.map(challenge => { const progress = Math.min(challenge.target, challenge.progress); const percent = Math.round((progress / challenge.target) * 100); return `<article class="daily-card ${challenge.done ? 'complete' : ''}"><div class="daily-card-top"><span class="daily-label">Today</span><span class="daily-reward">Earn ${challenge.rewardXp} XP and ${challenge.rewardCoins} tokens</span></div><strong>${escapeHtml(challenge.title)}</strong><p>${escapeHtml(challenge.description)}</p><div class="daily-progress"><span style="width:${percent}%"></span></div><div class="daily-meta"><span>${challenge.done ? 'Completed' : `${progress} of ${challenge.target}`}</span><span>${challenge.done ? 'Your reward was added.' : 'In progress'}</span></div></article>`; }).join('');
}
function renderShop() {
  $('#coin-stat').textContent = coins.toLocaleString();
  const rewardCards = SHOP_ITEMS.map(item => { const owned = shopInventory[item.id] || 0; const disabled = coins < item.cost ? 'disabled' : ''; return `<article class="shop-card"><div><span class="shop-label">Reward</span><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.description)}</p>${owned ? `<small>You own ${owned}.</small>` : ''}</div><button class="small-button shop-buy" data-shop-id="${item.id}" ${disabled}>${item.cost} tokens</button></article>`; }).join('');
  const skinCards = SKINS.map(item => {
    const owned = item.id === 'classic' || Boolean(shopInventory[item.id]);
    const equipped = equippedSkin === item.id;
    const disabled = (!owned && coins < item.cost) || equipped ? 'disabled' : '';
    const buttonText = equipped ? 'Equipped' : owned ? 'Equip' : `${item.cost} tokens`;
    const status = equipped ? 'Equipped now.' : owned ? 'Owned — ready to equip.' : '';
    return `<article class="shop-card skin-card"><div class="skin-card-main"><div class="skin-preview" style="--skin-color:${item.color};--skin-accent:${item.accent};--skin-glow:${item.glow}" aria-hidden="true"><span></span></div><div><span class="shop-label">Skin</span><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.description)}</p>${status ? `<small class="${equipped ? 'is-equipped' : ''}">${status}</small>` : ''}</div></div><button class="small-button shop-buy" data-shop-id="${item.id}" ${disabled}>${buttonText}</button></article>`;
  }).join('');
  $('#shop-list').innerHTML = `<div class="shop-section-title"><span>Power-ups & boosts</span><i></i></div>${rewardCards}<div class="shop-section-title"><span>Player skins</span><i></i></div>${skinCards}`;
}
function completeDailyChallenge(challenge) { challenge.done = true; xp += challenge.rewardXp; coins += challenge.rewardCoins; playSfx('task'); showCompletionToast(`Daily challenge completed. You earned ${challenge.rewardXp} XP and ${challenge.rewardCoins} tokens.`); }
function recordDailyProgress(type, amount = 1) { if (!amount) return; const state = ensureDailyState(); let changed = false; state.challenges.forEach(challenge => { if (!challenge.done && challenge.type === type) { challenge.progress = Math.min(challenge.target, challenge.progress + amount); changed = true; if (challenge.progress >= challenge.target) completeDailyChallenge(challenge); } }); if (changed) { save(); renderTasks(); } }
function buyShopItem(itemId) {
  const item = [...SHOP_ITEMS, ...SKINS].find(shopItem => shopItem.id === itemId);
  if (!item) return;
  if (SKINS.includes(item)) {
    const owned = item.id === 'classic' || Boolean(shopInventory[item.id]);
    if (owned) {
      if (equippedSkin === item.id) return;
      equippedSkin = item.id;
      save();
      renderShop();
      drawGame();
      showCompletionToast(`${item.title} equipped for your next run.`);
      return;
    }
    if (coins < item.cost) { showToast('You do not have enough tokens for that skin.'); return; }
    coins -= item.cost;
    shopInventory[item.id] = true;
    equippedSkin = item.id;
    save();
    renderTasks();
    showCompletionToast(`${item.title} unlocked and equipped.`);
    return;
  }
  if (coins < item.cost) { showToast('You do not have enough tokens for that reward.'); return; }
  coins -= item.cost;
  if (item.id === 'xp-cache') xp += 100;
  if (item.id === 'score-bank') score += 500;
  if (item.id === 'hunt-chip') shopInventory[item.id] = (shopInventory[item.id] || 0) + 1;
  save(); renderTasks(); renderShop(); showCompletionToast(`${item.title} is ready to use.`);
}
function renderTasks() {
  const filtered = tasks.filter(t => activeFilter === 'all' || (activeFilter === 'done' ? t.done : !t.done));
  taskList.innerHTML = filtered.map(task => `<div class="task-row ${task.done ? 'done' : ''}" data-id="${task.id}"><button class="task-check" aria-label="${task.done ? 'Mark this task active' : 'Complete this task'}">${task.done ? 'Completed' : ''}</button><div><span class="task-title">${escapeHtml(task.title)}</span><span class="task-meta"><span class="task-tag">${task.tag}</span><span class="task-xp">+${task.xp} XP</span></span></div><div class="task-actions"><button class="row-action edit-task" aria-label="Edit task">Edit</button><button class="row-action delete-task" aria-label="Delete task">Delete</button></div></div>`).join('');
  $('#empty-state').hidden = filtered.length > 0;
  $('#task-count').textContent = tasks.filter(t => !t.done).length;
  $('#all-count').textContent = tasks.length; $('#open-count').textContent = tasks.filter(t => !t.done).length; $('#done-count').textContent = tasks.filter(t => t.done).length;
  $('#xp-stat').textContent = xp.toLocaleString(); $('#score-stat').textContent = score.toLocaleString(); $('#game-score').textContent = String(score).padStart(6, '0');
  $('#xp-fill').style.width = `${Math.min(100, (xp % 1500) / 15)}%`;
  renderDailyChallenges();
  renderShop();
}
function escapeHtml(text) { return text.replace(/[&<>'"]/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#039;', '"':'&quot;' }[ch])); }
function openTaskDialog(task) { editingId = task?.id || null; $('#dialog-title').textContent = editingId ? 'Edit the task' : 'Add a task'; $('#task-id').value = editingId || ''; $('#task-title').value = task?.title || ''; $('#task-tag').value = task?.tag || 'Focus'; $('#task-xp').value = task?.xp || 100; $('#task-dialog').showModal(); setTimeout(() => $('#task-title').focus(), 50); }
function completeTask(task, how = '') {
  if (!task || task.done) return;
  task.done = true;
  task.completedAt = new Date().toISOString();
  if (how.trim()) task.completedHow = how.trim();
  xp += task.xp;
  score += task.xp;
  const completedTitle = task.title;
  tasks = tasks.filter(item => item.id !== task.id);
  save();
  renderTasks();
  playSfx('task');
  showCompletionToast(`Task completed. You earned ${task.xp} XP for “${completedTitle}”.`);
  resumeAfterPendingTask(task);
}

$('#add-task').addEventListener('click', () => openTaskDialog());
$('#task-form').addEventListener('submit', (e) => { e.preventDefault(); const title = $('#task-title').value.trim(); if (!title) return; const data = { title, tag: $('#task-tag').value, xp: Number($('#task-xp').value) }; if (editingId) Object.assign(tasks.find(t => t.id === editingId), data); else tasks.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), ...data, done: false }); save(); renderTasks(); $('#task-dialog').close(); });
document.querySelectorAll('.filter').forEach(btn => btn.addEventListener('click', () => { document.querySelectorAll('.filter').forEach(b => b.classList.remove('active')); btn.classList.add('active'); activeFilter = btn.dataset.filter; renderTasks(); }));
taskList.addEventListener('click', (e) => { const row = e.target.closest('.task-row'); if (!row) return; const task = tasks.find(t => t.id === row.dataset.id); if (e.target.closest('.task-check')) { if (task.done) { task.done = false; delete task.completedAt; delete task.completedHow; save(); renderTasks(); showToast('This task is active again.'); } else completeTask(task); } else if (e.target.closest('.edit-task')) openTaskDialog(task); else if (e.target.closest('.delete-task')) { if (task.id === pendingTaskId) { showToast('Complete the task before removing it.'); return; } tasks = tasks.filter(t => t.id !== task.id); save(); renderTasks(); } });
$('#shop-list').addEventListener('click', (e) => { const button = e.target.closest('[data-shop-id]'); if (button) buyShopItem(button.dataset.shopId); });
document.querySelectorAll('[data-scroll]').forEach(btn => btn.addEventListener('click', () => document.querySelector(btn.dataset.scroll).scrollIntoView({ behavior: 'smooth' })));
function updateSoundButton() { const button = $('#sound-toggle'); const label = audio.enabled ? 'Mute music' : 'Unmute music'; button.classList.toggle('active', audio.enabled); button.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${audio.enabled ? 'music_note' : 'music_off'}</span>`; button.setAttribute('aria-label', label); button.title = label; button.setAttribute('aria-pressed', String(audio.enabled)); }
$('#sound-toggle').addEventListener('click', () => { audio.enabled = !audio.enabled; localStorage.setItem('questline-sound-v2', audio.enabled ? 'on' : 'off'); if (audio.enabled) { ensureAudio(); playSfx('start'); if (gameRunning) startMusic(); } else stopMusic(); updateSoundButton(); });
function showToast(text) { const toast = $('#game-toast'); toast.textContent = text; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 1700); }
function showCompletionToast(text) { const toast = $('#game-toast'); toast.textContent = text; toast.classList.add('show', 'celebrate'); setTimeout(() => toast.classList.remove('show', 'celebrate'), 2600); }

// Lightweight Pac-Man-inspired canvas game. The maze is intentionally compact so it works well on GitHub Pages and mobile.
const canvas = $('#game-canvas'), ctx = canvas.getContext('2d');
const tile = 30, cols = 21, rows = 17;
let maze = [];
const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const ghostBlueprints = [
  { name: 'Blinky', color: '#ff425d', home: { x: 19, y: 1 }, spawn: { x: 19, y: 1 } },
  { name: 'Pinky', color: '#ff82bd', home: { x: 1, y: 1 }, spawn: { x: 19, y: 15 } },
  { name: 'Inky', color: '#48e9ff', home: { x: 19, y: 15 }, spawn: { x: 1, y: 15 } },
  { name: 'Clyde', color: '#ff9f43', home: { x: 1, y: 15 }, spawn: { x: 11, y: 15 } }
];
let player, ghosts, pellets, powerPellets, gameRunning = false, waitingForTask = false, pendingTaskId = null, endTaskId = null, endTaskPending = false, endTaskWaitRemaining = 0, endTaskWaitTimer = null, hunt = false, huntTimer = null, dash = false, dashTimer = null, frozen = false, freezeTimer = null, doubleScore = false, doubleTimer = null, beast = false, beastTimer = null, runStartedAt = 0, survivalTaskTriggered = false, keyDir = { x: 1, y: 0 }, desiredDir = { x: 1, y: 0 }, lastTick = 0, mode = 'scatter', modeSteps = 0;

function createMaze() {
  const grid = Array.from({ length: rows }, () => Array(cols).fill('#'));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = '.';
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = directions
      .map(dir => ({ x: current.x + dir.x * 2, y: current.y + dir.y * 2, dir }))
      .filter(next => next.x > 0 && next.x < cols - 1 && next.y > 0 && next.y < rows - 1 && grid[next.y][next.x] === '#')
      .sort(() => Math.random() - 0.5);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = options[0];
    grid[current.y + next.dir.y][current.x + next.dir.x] = '.';
    grid[next.y][next.x] = '.';
    stack.push({ x: next.x, y: next.y });
  }
  const loopCandidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (grid[y][x] !== '#') continue;
      const horizontal = grid[y][x - 1] === '.' && grid[y][x + 1] === '.';
      const vertical = grid[y - 1][x] === '.' && grid[y + 1][x] === '.';
      if (horizontal || vertical) loopCandidates.push({ x, y });
    }
  }
  loopCandidates.sort(() => Math.random() - 0.5).slice(0, 10).forEach(cell => { grid[cell.y][cell.x] = '.'; });
  return grid.map(row => row.join(''));
}

function randomPowerPellets() {
  const reserved = new Set([
    `${player.x},${player.y}`,
    ...ghostBlueprints.map(ghost => `${ghost.spawn.x},${ghost.spawn.y}`)
  ]);
  const candidates = [];
  maze.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === '.' && !reserved.has(`${x},${y}`)) candidates.push({ x, y });
  }));
  candidates.sort(() => Math.random() - 0.5);
  const types = ['hunt', 'dash', 'freeze', 'double', 'beast', 'hunt'].sort(() => Math.random() - 0.5);
  return types.map((type, index) => ({ ...candidates[index], eaten: false, type }));
}

function resetGame() {
  maze = createMaze();
  player = { x: 1, y: 1 };
  ghosts = ghostBlueprints.map(ghost => ({ ...ghost, x: ghost.spawn.x, y: ghost.spawn.y, alive: true, lastDir: { x: 0, y: 0 } }));
  pellets = [];
  maze.forEach((row, y) => [...row].forEach((cell, x) => { if (cell === '.') pellets.push({ x, y }); }));
  [huntTimer, dashTimer, freezeTimer, doubleTimer, beastTimer].forEach(timer => { if (timer) clearTimeout(timer); });
  huntTimer = dashTimer = freezeTimer = doubleTimer = beastTimer = null;
  hunt = dash = frozen = doubleScore = beast = false;
  runStartedAt = 0;
  survivalTaskTriggered = false;
  powerPellets = randomPowerPellets();
  mode = 'scatter';
  modeSteps = 0;
}

function drawGame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000007';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#182cff';
  ctx.lineWidth = 2;
  ctx.lineCap = 'square';
  ctx.beginPath();
  maze.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell !== '#') return;
    const left = x * tile;
    const top = y * tile;
    const right = left + tile;
    const bottom = top + tile;
    if (isOpen(x, y - 1)) { ctx.moveTo(left, top); ctx.lineTo(right, top); }
    if (isOpen(x + 1, y)) { ctx.moveTo(right, top); ctx.lineTo(right, bottom); }
    if (isOpen(x, y + 1)) { ctx.moveTo(left, bottom); ctx.lineTo(right, bottom); }
    if (isOpen(x - 1, y)) { ctx.moveTo(left, top); ctx.lineTo(left, bottom); }
  }));
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd6d6';
  pellets.forEach(p => { ctx.beginPath(); ctx.arc(p.x * tile + 15, p.y * tile + 15, 2, 0, Math.PI * 2); ctx.fill(); });
  const powerStyle = { hunt: { color: '#ff4b6e', label: 'H' }, dash: { color: '#39a8ff', label: 'D' }, freeze: { color: '#7a6cff', label: 'F' }, double: { color: '#fff000', label: '2' }, beast: { color: '#69d66e', label: 'B' } };
  powerPellets.filter(powerUp => !powerUp.eaten).forEach(powerUp => {
    const style = powerStyle[powerUp.type];
    ctx.fillStyle = style.color;
    ctx.beginPath();
    ctx.arc(powerUp.x * tile + 15, powerUp.y * tile + 15, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000007';
    ctx.font = "bold 8px 'Space Mono', monospace";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.label, powerUp.x * tile + 15, powerUp.y * tile + 15);
  });
  drawPac(player.x * tile + 15, player.y * tile + 15, keyDir);
  ghosts.filter(ghost => ghost.alive).forEach(ghost => drawGhost(ghost.x * tile + 15, ghost.y * tile + 15, ghost.color));
}

function drawPac(x, y, dir) {
  const skin = SKINS.find(item => item.id === equippedSkin) || SKINS[0];
  const angle = Math.atan2(dir.y, dir.x);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = skin.color;
  ctx.shadowColor = skin.glow;
  ctx.shadowBlur = skin.id === 'classic' ? 0 : 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 11, 0.28, Math.PI * 2 - 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = skin.accent;
  ctx.fillRect(4, -7, 3, 3);
  ctx.fillRect(-7, 7, 4, 2);
  ctx.restore();
}

function drawGhost(x, y, color) {
  ctx.fillStyle = hunt ? '#6671d7' : frozen ? '#9c8cff' : color;
  ctx.beginPath();
  ctx.arc(x, y - 2, 10, Math.PI, 0);
  ctx.lineTo(x + 10, y + 10);
  ctx.lineTo(x + 5, y + 6);
  ctx.lineTo(x, y + 10);
  ctx.lineTo(x - 5, y + 6);
  ctx.lineTo(x - 10, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(x - 6, y - 4, 4, 5);
  ctx.fillRect(x + 3, y - 4, 4, 5);
  ctx.fillStyle = '#242b6a';
  ctx.fillRect(x - 5, y - 3, 2, 3);
  ctx.fillRect(x + 4, y - 3, 2, 3);
}

function isOpen(x, y) { return maze[y]?.[x] === '.'; }
function canMove(x, y) { return isOpen(x, y); }
function sameTile(a, b) { return a.x === b.x && a.y === b.y; }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function reverseOf(dir) { return { x: -dir.x, y: -dir.y }; }

function validDirections(ghost) {
  let valid = directions.filter(dir => canMove(ghost.x + dir.x, ghost.y + dir.y));
  if (valid.length > 1 && (ghost.lastDir.x || ghost.lastDir.y)) {
    const reverse = reverseOf(ghost.lastDir);
    const withoutReverse = valid.filter(dir => dir.x !== reverse.x || dir.y !== reverse.y);
    if (withoutReverse.length) valid = withoutReverse;
  }
  return valid;
}

function tilesAhead(amount) { return { x: player.x + keyDir.x * amount, y: player.y + keyDir.y * amount }; }

function inkyTarget() {
  const blinky = ghosts.find(ghost => ghost.name === 'Blinky');
  const spot = tilesAhead(2);
  return { x: spot.x * 2 - blinky.x, y: spot.y * 2 - blinky.y };
}

function ghostTarget(ghost) {
  const blinkyChasesEarly = ghost.name === 'Blinky' && pellets.length <= 8;
  if (mode === 'scatter' && !blinkyChasesEarly) return ghost.home;
  if (ghost.name === 'Blinky') return { x: player.x, y: player.y };
  if (ghost.name === 'Pinky') return tilesAhead(4);
  if (ghost.name === 'Inky') return inkyTarget();
  return distance(ghost, player) > 8 ? { x: player.x, y: player.y } : ghost.home;
}

function moveGhost(ghost) {
  const options = validDirections(ghost);
  if (!options.length) return;
  const target = ghostTarget(ghost);
  options.sort((a, b) => {
    const aDistance = distance({ x: ghost.x + a.x, y: ghost.y + a.y }, target);
    const bDistance = distance({ x: ghost.x + b.x, y: ghost.y + b.y }, target);
    return aDistance - bDistance;
  });
  const chosen = options[0];
  ghost.lastDir = chosen;
  ghost.x += chosen.x;
  ghost.y += chosen.y;
}

function showGameOverlay(title, copy, buttonText) {
  $('#overlay-title').textContent = title;
  $('#overlay-copy').innerHTML = copy;
  $('#start-game').innerHTML = `${buttonText} <span>></span>`;
  const overlay = $('#game-overlay');
  overlay.hidden = false;
  overlay.classList.remove('is-hidden');
}

function endRun() {
  gameRunning = false;
  stopMusic();
  playSfx('death');
  showToast('A ghost caught you. Complete the task before trying again.');
  showGameOverlay('The run has ended', 'A ghost caught you.<br />Complete the task below before you start another run.', 'Start another run');
  showEndTaskPrompt('Defeat checkpoint');
}

function activateHuntMode() {
  hunt = true;
  if (huntTimer) clearTimeout(huntTimer);
  huntTimer = setTimeout(() => {
    hunt = false;
    huntTimer = null;
  }, 9000);
  showToast('Hunt Mode is active for nine seconds.');
}

function activatePowerUp(powerUp) {
  playSfx(powerUp.type === 'hunt' ? 'power' : powerUp.type);
  if (powerUp.type === 'hunt') {
    activateHuntMode();
    return;
  }
  if (powerUp.type === 'dash') {
    dash = true;
    if (dashTimer) clearTimeout(dashTimer);
    dashTimer = setTimeout(() => { dash = false; dashTimer = null; }, 6000);
    showToast('Dash Mode is active, so you are moving faster.');
    return;
  }
  if (powerUp.type === 'freeze') {
    frozen = true;
    if (freezeTimer) clearTimeout(freezeTimer);
    freezeTimer = setTimeout(() => { frozen = false; freezeTimer = null; }, 5000);
    showToast('Freeze Field is active, so the ghosts have stopped moving.');
    return;
  }
  if (powerUp.type === 'beast') {
    [huntTimer, dashTimer, doubleTimer].forEach(timer => { if (timer) clearTimeout(timer); });
    huntTimer = dashTimer = doubleTimer = null;
    beast = true;
    hunt = true;
    dash = true;
    doubleScore = true;
    if (beastTimer) clearTimeout(beastTimer);
    beastTimer = setTimeout(() => {
      beast = false;
      hunt = false;
      dash = false;
      doubleScore = false;
      beastTimer = null;
    }, 10000);
    showToast('Beast Mode is active for ten seconds. You can hunt ghosts, move faster, and earn double points.');
    return;
  }
  doubleScore = true;
  if (doubleTimer) clearTimeout(doubleTimer);
  doubleTimer = setTimeout(() => { doubleScore = false; doubleTimer = null; }, 8000);
  showToast('Double-score mode is active. Make the most of it.');
}

function resolveCollisions() {
  for (const ghost of ghosts) {
    if (!ghost.alive || !sameTile(ghost, player)) continue;
    if (hunt) {
      ghost.alive = false;
      playSfx('ghost');
      const reward = doubleScore ? 500 : 250;
      score += reward;
      recordDailyProgress('ghost', 1);
      save();
      renderTasks();
      showToast(`${ghost.name} was defeated. You earned ${reward} points.`);
      if (ghosts.every(candidate => !candidate.alive)) {
        gameRunning = false;
        stopMusic();
        playSfx('clear');
        showGameOverlay('Every ghost is gone', 'You defeated every ghost.<br />Complete the task below before starting another run.', 'Start another run');
        showEndTaskPrompt('All ghosts defeated');
      } else {
        showToast('That ghost is gone. Keep hunting while the power-up lasts.');
      }
    } else {
      endRun();
      return true;
    }
  }
  return waitingForTask || !gameRunning;
}

function triggerSurvivalTask() {
  survivalTaskTriggered = true;
  recordDailyProgress('survive', 60);
  const openTasks = tasks.filter(t => !t.done);
  if (!openTasks.length) {
    showToast('You survived for 60 seconds, but there are no open tasks right now.');
    runStartedAt = performance.now();
    survivalTaskTriggered = false;
    return;
  }
  showUnlock('Survival checkpoint');
}

function step() {
  if (!gameRunning) return;
  if (!survivalTaskTriggered && runStartedAt && performance.now() - runStartedAt >= 60000) {
    triggerSurvivalTask();
    return;
  }
  modeSteps += 1;
  if (mode === 'scatter' && (modeSteps >= 20 || pellets.length <= 8)) {
    mode = 'chase';
    showToast('The ghosts are now chasing you.');
  }

  let nextX = player.x + desiredDir.x;
  let nextY = player.y + desiredDir.y;
  if (canMove(nextX, nextY)) keyDir = { ...desiredDir };
  nextX = player.x + keyDir.x;
  nextY = player.y + keyDir.y;
  if (canMove(nextX, nextY)) {
    player.x = nextX;
    player.y = nextY;
  }

  const atePellet = pellets.some(pellet => pellet.x === player.x && pellet.y === player.y);
  if (atePellet) { playSfx('pellet'); recordDailyProgress('pellet', 1); }
  pellets = pellets.filter(pellet => !(pellet.x === player.x && pellet.y === player.y));
  const powerUp = powerPellets.find(item => !item.eaten && sameTile(item, player));
  if (powerUp) {
    powerUp.eaten = true;
    activatePowerUp(powerUp);
    recordDailyProgress('power', 1);
  }
  if (resolveCollisions()) return;

  if (!frozen) {
    for (const ghost of ghosts) {
      if (!ghost.alive || waitingForTask) continue;
      const moves = ghost.name === 'Blinky' && (mode === 'chase' || pellets.length <= 8) ? 2 : 1;
      for (let move = 0; move < moves; move += 1) {
        moveGhost(ghost);
        if (resolveCollisions()) return;
      }
    }
  }
  if (waitingForTask) return;
  if (!pellets.length) {
    showToast('You cleared the level and earned 500 points.');
    stopMusic();
    playSfx('clear');
    score += 500;
    recordDailyProgress('score', 500);
    save();
    renderTasks();
    gameRunning = false;
    showGameOverlay('You cleared the level', 'That was a strong run.<br />Complete the task below before trying for a new high score.', 'Start another run');
    showEndTaskPrompt('Level cleared');
  }
}

function animate(t) { const tickRate = dash ? 150 : 260; if (t - lastTick > tickRate) { step(); lastTick = t; } drawGame(); requestAnimationFrame(animate); }
function resumeAfterPendingTask(task) { if (!waitingForTask || task.id !== pendingTaskId || !task.done) return; waitingForTask = false; pendingTaskId = null; gameRunning = true; runStartedAt = performance.now(); survivalTaskTriggered = false; startMusic(); showToast('Your task is complete, so the run is continuing.'); }
function randomOpenTask() { const openTasks = tasks.filter(t => !t.done); return openTasks.length ? openTasks[Math.floor(Math.random() * openTasks.length)] : null; }
function showUnlock(reason = 'All ghosts defeated') { const task = randomOpenTask(); if (!task) { showToast('All of your tasks are complete. Nice work.'); return; } stopMusic(); waitingForTask = true; gameRunning = false; pendingTaskId = task.id; $('#unlock-label').textContent = reason; $('#reward-xp').textContent = `${task.xp} XP`; $('#unlocked-task').textContent = task.title; $('#complete-dialog').showModal(); }
function showEndTaskPrompt(reason) { const task = randomOpenTask(); if (!task) { showToast(`${reason}. There are no open tasks right now.`); return; } stopMusic(); gameRunning = false; if (endTaskWaitTimer) clearInterval(endTaskWaitTimer); endTaskId = task.id; endTaskPending = true; endTaskWaitRemaining = 10; $('#end-task-label').textContent = reason; $('#end-task-name').textContent = task.title; $('#end-task-finished').checked = false; $('#end-task-how').value = ''; $('#end-task-wait').textContent = `Please wait ${endTaskWaitRemaining} seconds before confirming.`; $('#end-task-confirm').disabled = true; document.body.classList.add('page-frozen'); $('#end-task-dialog').showModal(); endTaskWaitTimer = setInterval(() => { endTaskWaitRemaining -= 1; $('#end-task-wait').textContent = endTaskWaitRemaining > 0 ? `Please wait ${endTaskWaitRemaining} seconds before confirming.` : 'You can confirm the task now.'; updateEndTaskConfirm(); if (endTaskWaitRemaining <= 0) { clearInterval(endTaskWaitTimer); endTaskWaitTimer = null; } }, 1000); setTimeout(() => $('#end-task-how').focus(), 50); }
function updateEndTaskConfirm() { $('#end-task-confirm').disabled = endTaskWaitRemaining > 0 || !($('#end-task-finished').checked && $('#end-task-how').value.trim()); }
function startGame() { if (waitingForTask || endTaskPending) return; const useHuntChip = (shopInventory['hunt-chip'] || 0) > 0; resetGame(); if (useHuntChip) { shopInventory['hunt-chip'] -= 1; save(); } gameRunning = true; runStartedAt = performance.now(); hunt = false; ensureAudio(); playSfx('start'); startMusic(); if (useHuntChip) activateHuntMode(); const overlay = $('#game-overlay'); overlay.hidden = true; overlay.classList.add('is-hidden'); keyDir = { x: 1, y: 0 }; desiredDir = { x: 1, y: 0 }; canvas.focus(); drawGame(); }
$('#start-game').addEventListener('click',startGame);
$('#restart-game').addEventListener('click',startGame);
const directionMap={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0],KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]};
function keyboardDirection(event) {
  const key = event.code && directionMap[event.code] ? event.code : event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return directionMap[key];
}
window.addEventListener('keydown', event => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  const d = keyboardDirection(event);
  if (!d) return;
  event.preventDefault();
  if (!gameRunning && !waitingForTask && !endTaskPending) startGame();
  desiredDir = { x: d[0], y: d[1] };
});
document.querySelectorAll('[data-move]').forEach(button=>button.addEventListener('pointerdown',()=>{const d=directionMap[{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[button.dataset.move]];desiredDir={x:d[0],y:d[1]};if(!gameRunning&&!waitingForTask&&!endTaskPending)startGame();}));
$('#complete-dialog').addEventListener('cancel',(e)=>{if(waitingForTask)e.preventDefault();});
$('#focus-unlock').addEventListener('click',()=>{$('#complete-dialog').close();activeFilter='all';document.querySelectorAll('.filter').forEach(button=>button.classList.toggle('active',button.dataset.filter==='all'));renderTasks();document.querySelector('#tasks-panel').scrollIntoView({behavior:'smooth'});showToast('Open the task and complete it to continue the run.');});
$('#end-task-finished').addEventListener('change', updateEndTaskConfirm);
$('#end-task-how').addEventListener('input', updateEndTaskConfirm);
$('#end-task-dialog').addEventListener('cancel', (e) => { if (endTaskPending) e.preventDefault(); });
$('#end-task-form').addEventListener('submit', (e) => { e.preventDefault(); const task = tasks.find(item => item.id === endTaskId); const how = $('#end-task-how').value.trim(); if (!endTaskPending || endTaskWaitRemaining > 0 || !task || !$('#end-task-finished').checked || !how) return; if (endTaskWaitTimer) clearInterval(endTaskWaitTimer); endTaskWaitTimer = null; completeTask(task, how); endTaskPending = false; endTaskId = null; endTaskWaitRemaining = 0; document.body.classList.remove('page-frozen'); $('#end-task-dialog').close(); showToast('The task is confirmed. Nice work.'); });
resetGame();renderTasks();updateSoundButton();requestAnimationFrame(animate); setInterval(()=>{ $('#clock').textContent=new Date().toLocaleTimeString([], {hour12:false}); if (dailyState && dailyState.date !== localDateKey()) renderTasks(); },1000); $('#clock').textContent=new Date().toLocaleTimeString([], {hour12:false});
