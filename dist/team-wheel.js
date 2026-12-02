'use strict';

const get = id => document.getElementById(id);
const input = get('players');
const teamCount = get('team-count');
const pickOrder = get('pick-order');
const spinButton = get('spin');
const wheel = get('wheel');
const context = wheel.getContext('2d');
const colors = ['#473258', '#7863a1', '#354955', '#7a4674', '#46542c', '#565380', '#8a5369', '#2e6a65'];
const turn = Math.PI * 2;
let rotation = 0;
let draft;
let activeAnimation;
let paused = false;
let room;
let revision = 0;
let scene;

function playerNames() {
  return input.value.split(/\r?\n/u).map(name => name.trim()).filter(Boolean);
}

function drawWheel(names) {
  if (!context) return;
  const count = names.length || colors.length;
  const slice = turn / count;
  const center = wheel.width / 2;
  const radius = center - 6;
  context.clearRect(0, 0, wheel.width, wheel.height);
  for (let index = 0; index < count; index += 1) {
    const angle = index * slice;
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, radius, angle, angle + slice);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    if (count <= 60) {
      context.lineWidth = 2;
      context.strokeStyle = '#211f2b';
      context.stroke();
    }
    if (!names.length || count > 32) continue;
    context.save();
    context.translate(center, center);
    const labelAngle = angle + slice / 2;
    const flip = Math.cos(labelAngle) < 0;
    context.rotate(labelAngle + (flip ? Math.PI : 0));
    context.fillStyle = '#fff7ff';
    context.font = '700 ' + Math.min(30, Math.max(18, 310 / count)) + 'px system-ui';
    context.textBaseline = 'middle';
    context.textAlign = flip ? 'left' : 'right';
    context.fillText(names[index], (flip ? -1 : 1) * radius * .88, 0, radius * .64);
    context.restore();
  }
}

function showTeams(teams, sizes) {
  const results = get('team-results');
  results.replaceChildren();
  teams.forEach((names, index) => {
    const card = document.createElement('article');
    card.className = 'result-team';
    const heading = document.createElement('h3');
    heading.textContent = 'Team ' + (index + 1) + ' · ' + names.length + '/' + sizes[index];
    const list = document.createElement('ul');
    names.forEach(name => {
      const item = document.createElement('li');
      item.dir = 'auto';
      item.textContent = name;
      list.append(item);
    });
    card.append(heading, list);
    results.append(card);
  });
  get('results').hidden = false;
}

function spinAnimation(from, to, duration) {
  if (duration <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches || !wheel.animate) return null;
  return wheel.animate(
    [{transform: 'rotate(' + from + 'deg)'}, {transform: 'rotate(' + to + 'deg)'}],
    {duration, easing: 'cubic-bezier(.15,.75,.2,1)'}
  );
}

function roomStatus(text) {
  const status = get('room-status');
  if (status.textContent !== text) status.textContent = text;
  status.hidden = !text;
}

function publishScene(state) {
  const displaySpin = get('allow-display-spin').checked === true;
  const count = teamCount.valueAsNumber;
  const canSpin = displaySpin && !paused && !state.spin && !state.teams &&
    Number.isInteger(count) && count >= 2 && count <= playerNames().length;
  scene = {type: 'wheel-state', ...state, revision: ++revision, displaySpin, canSpin, paused};
  room?.send(scene);
}

function createRoom() {
  if (!window.crypto?.randomUUID || !window.crypto.subtle) {
    roomStatus('Open the site over HTTPS in a current browser to create a room.');
    return;
  }
  const id = crypto.randomUUID();
  const secret = crypto.randomUUID();
  const url = new URL('team-wheel-display.html', location.href);
  url.hash = id + '.' + secret;
  get('display-link').value = url.href;
  get('open-room').href = url.href;
  get('create-room').hidden = true;
  get('room-link').hidden = false;
  const displays = new Map();
  let relayReady = false;

  function showStatus() {
    if (displays.size) roomStatus('Display connected');
    else if (relayReady) roomStatus('Room ready. Open the link on your other screen.');
    else roomStatus('Connecting the room for other devices…');
  }

  room = openWheelRoom(id, secret, true, (message, route) => {
    if (message?.type === 'wheel-spin') {
      if (scene.canSpin && message.revision === scene.revision && get('allow-display-spin').checked) void drawPlayer();
      return;
    }
    if (message?.type !== 'wheel-ready' || !wheelRoomId.test(message.id)) return;
    displays.set(message.id, performance.now());
    room.send(scene, route);
    showStatus();
  }, ready => {
    relayReady = ready;
    showStatus();
  });
  showStatus();
  setInterval(() => {
    const cutoff = performance.now() - 12000;
    for (const [display, seen] of displays) {
      if (seen < cutoff) displays.delete(display);
    }
    showStatus();
  }, 3000);
}

function startWheelDisplay() {
  drawWheel([]);
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !wheelRoomId.test(part))) {
    roomStatus('Open the display link from the Team Wheel host.');
    return;
  }
  if (!window.crypto?.randomUUID || !window.crypto.subtle) {
    roomStatus('Open the display link in a current browser over HTTPS.');
    return;
  }
  const [id, secret] = parts;
  const hello = {type: 'wheel-ready', id: crypto.randomUUID()};
  let lastSeen = -Infinity;
  let viewedRevision = 0;
  let animation;
  let relayReady = false;
  const displaySpinButton = get('display-spin');
  let canSpin = false;
  let pendingRevision;

  function connectionStatus() {
    if (performance.now() - lastSeen < 12000) return;
    displaySpinButton.disabled = true;
    roomStatus(relayReady ? 'Waiting for the Team Wheel host…' : 'Connecting to the wheel room…');
  }

  function receive(state) {
    if (state?.type !== 'wheel-state' || !Number.isSafeInteger(state.revision) || state.revision < viewedRevision) return;
    lastSeen = performance.now();
    roomStatus(state.paused ? 'Draw stopped' : '');
    canSpin = state.canSpin === true;
    displaySpinButton.hidden = !state.displaySpin || Boolean(state.teams);
    displaySpinButton.disabled = !canSpin || pendingRevision === state.revision;
    if (state.revision === viewedRevision) return;
    viewedRevision = state.revision;
    displaySpinButton.textContent = state.spin ? 'Spinning…' : 'Spin';
    animation?.cancel();
    get('wheel-stage').hidden = Boolean(state.teams);
    if (state.teams) {
      showTeams(state.teams, state.sizes);
      return;
    }
    get('results').hidden = true;
    drawWheel(state.names);
    wheel.style.transform = 'rotate(' + state.rotation + 'deg)';
    if (state.spin) {
      const {from, to, endTime, duration} = state.spin;
      const left = Math.min(duration, endTime - Date.now());
      const elapsed = Math.max(0, 1 - left / duration);
      animation = spinAnimation(from + (to - from) * elapsed, to, left);
    }
  }

  const connection = openWheelRoom(id, secret, false, receive, ready => {
    relayReady = ready;
    connectionStatus();
  });
  displaySpinButton.addEventListener('click', () => {
    if (displaySpinButton.disabled || !canSpin) return;
    const requestedRevision = viewedRevision;
    pendingRevision = requestedRevision;
    displaySpinButton.disabled = true;
    connection.send({type: 'wheel-spin', revision: requestedRevision});
    setTimeout(() => {
      if (pendingRevision === requestedRevision) pendingRevision = undefined;
      if (viewedRevision === requestedRevision && canSpin && performance.now() - lastSeen < 12000) {
        displaySpinButton.disabled = false;
      }
    }, 2000);
  });
  connection.send(hello);
  setInterval(() => {
    connection.send(hello);
    connectionStatus();
  }, 3000);
}

function clearError() {
  get('wheel-error').hidden = true;
  input.removeAttribute('aria-invalid');
  teamCount.removeAttribute('aria-invalid');
}

function showError(field, message) {
  const error = get('wheel-error');
  error.textContent = message;
  error.hidden = false;
  field.setAttribute('aria-invalid', 'true');
  field.focus();
}

function refreshSetup() {
  activeAnimation?.cancel();
  activeAnimation = undefined;
  paused = false;
  rotation = 0;
  wheel.style.transform = 'rotate(0deg)';
  draft = undefined;
  const names = playerNames();
  get('player-count').textContent = names.length + (names.length === 1 ? ' player' : ' players');
  if (names.length >= 2) teamCount.max = names.length;
  else teamCount.removeAttribute('max');
  get('results').hidden = true;
  get('wheel-status').textContent = '';
  updateDrawControls();
  clearError();
  drawWheel(names);
  publishScene({names, rotation});
}

function updateDrawControls() {
  const progress = get('draw-progress');
  const stop = get('stop-draw');
  stop.disabled = !draft || draft.complete;
  stop.textContent = paused ? 'Resume draw' : 'Stop draw';
  get('restart-draw').disabled = !draft;
  input.disabled = teamCount.disabled = pickOrder.disabled = Boolean(activeAnimation);
  spinButton.disabled = Boolean(activeAnimation) || paused;
  if (!draft) {
    spinButton.textContent = 'Pick one player for Team 1';
    progress.textContent = pickOrder.value === 'alternate'
      ? 'Each spin picks one player for the next team in order.'
      : 'Each spin picks one player. The remaining players fill the last team.';
    return;
  }
  if (draft.complete) {
    spinButton.textContent = 'Start a new draw';
    progress.textContent = 'All teams are ready.';
    return;
  }
  const team = draft.current + 1;
  const spots = draft.sizes[draft.current] - draft.teams[draft.current].length;
  spinButton.textContent = 'Pick one player for Team ' + team;
  progress.textContent = paused ? 'Resume the draw to keep picking players.'
    : 'Team ' + team + ' needs ' + spots + (spots === 1 ? ' more player.' : ' more players.');
}

async function drawPlayer(event) {
  event?.preventDefault();
  if (spinButton.disabled) return;
  clearError();
  const names = playerNames();
  const count = teamCount.valueAsNumber;
  if (names.length < 2) {
    showError(input, 'Enter at least two player names.');
    return;
  }
  if (!Number.isInteger(count) || count < 2 || count > names.length) {
    showError(teamCount, 'Choose between 2 and ' + names.length + ' teams.');
    return;
  }

  if (!draft || draft.complete) {
    draft = {
      teams: Array.from({length: count}, () => []),
      sizes: Array.from({length: count}, (_, index) =>
        Math.floor(names.length / count) + Number(index < names.length % count)),
      remaining: names,
      alternate: pickOrder.value === 'alternate',
      current: 0,
      complete: false
    };
    get('results').hidden = true;
  }
  const {teams, sizes, remaining, current} = draft;
  const lastTeam = teams.length - 1;
  const pick = Math.floor(Math.random() * remaining.length);
  const namesOnWheel = remaining.slice();
  drawWheel(namesOnWheel);

  get('wheel-status').textContent = 'Picking for Team ' + (current + 1) + '…';

  // Bring the selected slice to the pointer at twelve o'clock.
  const target = (270 - (pick + .5) * 360 / remaining.length + 360) % 360;
  const distance = (target - rotation + 360) % 360;
  const end = rotation + 360 * 4 + distance;
  const duration = 2000;
  const animation = spinAnimation(rotation, end, duration);
  activeAnimation = animation;
  updateDrawControls();
  if (animation) {
    publishScene({
      names: namesOnWheel, rotation: target,
      spin: {from: rotation, to: end, duration, endTime: Date.now() + duration}
    });
    await animation.finished.catch(() => {});
    if (activeAnimation !== animation) return;
  }
  activeAnimation = undefined;
  rotation = target;
  wheel.style.transform = 'rotate(' + rotation + 'deg)';
  const [player] = remaining.splice(pick, 1);
  teams[current].push(player);
  let status = player + ' joins Team ' + (current + 1) + '.';
  if (draft.alternate) {
    draft.current = (current + 1) % teams.length;
    draft.complete = remaining.length === 0;
  } else {
    if (teams[current].length === sizes[current]) draft.current += 1;
    if (draft.current === lastTeam) {
      teams[lastTeam] = remaining.splice(0);
      draft.complete = true;
      status += ' The remaining players make up Team ' + (lastTeam + 1) + '.';
    }
  }
  showTeams(teams, sizes);
  publishScene(draft.complete ? {teams, sizes} : {names: namesOnWheel, rotation});
  get('wheel-status').textContent = status;
  updateDrawControls();
}

if (input) {
  input.addEventListener('input', refreshSetup);
  teamCount.addEventListener('input', refreshSetup);
  pickOrder.addEventListener('change', refreshSetup);
  get('wheel-setup').addEventListener('submit', drawPlayer);
  get('stop-draw').addEventListener('click', () => {
    if (!draft || draft.complete) return;
    paused = !paused;
    activeAnimation?.cancel();
    activeAnimation = undefined;
    drawWheel(draft.remaining);
    get('wheel-status').textContent = paused ? 'Draw stopped' : 'Draw resumed';
    publishScene({names: draft.remaining.slice(), rotation});
    updateDrawControls();
  });
  get('restart-draw').addEventListener('click', refreshSetup);
  get('create-room').addEventListener('click', createRoom);
  get('allow-display-spin').addEventListener('change', () => publishScene(scene));
  get('copy-room').addEventListener('click', async () => {
    const link = get('display-link');
    try {
      await navigator.clipboard.writeText(link.value);
      get('copy-room-status').textContent = 'Link copied';
    } catch {
      link.select();
      get('copy-room-status').textContent = 'Copy the selected display link.';
    }
  });
  refreshSetup();
} else {
  startWheelDisplay();
}

