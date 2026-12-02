'use strict';

const roomStatus = document.getElementById('ground-room-status');
const groundRoom = document.getElementById('ground-room');
const share = document.getElementById('ground-share');
const link = document.getElementById('ground-link');
const open = document.getElementById('open-ground-display');
const groundGet = id => document.getElementById(id);
const timer = groundGet('ground-timer');
const duration = groundGet('ground-duration');
const auto = groundGet('ground-auto');
const displayScoring = groundGet('ground-allow-score');
const timeLeft = deadline => Math.max(0, deadline - performance.now());
let round = 0;
let attempt = 0;
let running = false;
let expired = false;
let deadline;
let nextAt;
let stoppedTime = null;
let message = '';
const processedAwards = new Set();

function getRoundState() {
  return {
    round, attempt, running, expired, message,
    time: deadline === undefined ? stoppedTime : timeLeft(deadline),
    nextIn: nextAt === undefined ? null : timeLeft(nextAt),
    scoreAllowed: running || !timer.checked,
    remoteScore: displayScoring.checked
  };
}

function showRound(state) {
  const label = groundGet('ground-round-status');
  const clock = groundGet('clock');
  label.hidden = !state.round;
  if (state.round) {
    const next = state.nextIn === null ? '' : ' · Next round in ' + Math.ceil(state.nextIn / 1000) + 's';
    const summary = 'Round ' + state.round + ' · ' + state.message + next;
    if (label.textContent !== summary) label.textContent = summary;
  }
  clock.hidden = state.time === null;
  if (state.time !== null) {
    const seconds = Math.ceil(state.time / 1000);
    clock.dataset.urgent = String(seconds < 10);
    clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  rows.forEach(({add}) => {
    add.hidden = showingGroundRoom && !state.remoteScore;
    add.disabled = !state.scoreAllowed || (showingGroundRoom && !state.remoteScore);
  });
}

function updateGroundHost() {
  const state = getRoundState();
  showRound(state);
  groundGet('ground-start').disabled = running;
  groundGet('ground-stop').disabled = !running && nextAt === undefined;
  groundGet('ground-restart').disabled = !round;
  timer.disabled = duration.disabled = running;
}

function publishGround() {
  render(gameNightScores.read('ground-games'));
  updateGroundHost();
}

function beginGround(restart = false) {
  if (!restart) round += 1;
  attempt += 1;
  expired = false;
  running = true;
  message = 'In play';
  stoppedTime = null;
  nextAt = undefined;
  deadline = timer.checked ? performance.now() + duration.valueAsNumber * 1000 : undefined;
  timerChime.observe(attempt, deadline !== undefined, false);
}

function endGround(timedOut) {
  stoppedTime = deadline === undefined ? stoppedTime : timeLeft(deadline);
  running = false;
  expired = timedOut;
  message = timedOut ? 'Time’s up' : 'Round stopped';
  deadline = undefined;
  nextAt = timedOut && auto.checked ? performance.now() + 5000 : undefined;
  timerChime.observe(attempt, false, timedOut);
  publishGround();
}

function refreshGround() {
  if (running && deadline !== undefined && timeLeft(deadline) === 0) endGround(true);
  else if (nextAt !== undefined && timeLeft(nextAt) === 0) {
    nextAt = undefined;
    if (!timer.checked || duration.validity.valid) beginGround();
    publishGround();
  }
  updateGroundHost();
}

function awardGround(index, expectedAttempt = attempt) {
  refreshGround();
  if (expectedAttempt !== attempt || !getRoundState().scoreAllowed) return;
  const team = gameNightScores.read('ground-games')[index];
  if (!team) return;
  gameNightScores.addPoints(index, 1, 'ground-games');
  if (running) beginGround();
  status.textContent = team.name + ' gained 1 point.';
  publishGround();
}

function setGroundStatus(message) {
  if (roomStatus.textContent !== message) roomStatus.textContent = message;
}

function createGroundRoom() {
  if (!window.crypto?.randomUUID || !crypto.subtle) {
    setGroundStatus('Open the site over HTTPS to create a room.');
    return;
  }
  const id = crypto.randomUUID();
  const secret = crypto.randomUUID();
  const url = new URL(location.href);
  url.hash = id + '.' + secret;
  link.value = url.href;
  open.href = url.href;
  share.hidden = false;
  document.getElementById('create-ground-room').hidden = true;
  let revision = 0;
  let lastViewer = -Infinity;
  let online = false;

  function updateStatus() {
    if (performance.now() - lastViewer < 12000) setGroundStatus('Display connected');
    else setGroundStatus(online ? 'Room ready. Open the display link.' : 'Connecting the display…');
  }

  function sendScores(teams, route) {
    room.send({type: 'ground-scores', revision: ++revision, teams, roundState: getRoundState()}, route);
  }

  const room = openDisplayRoom('ground-games', id, secret, true, (message, route) => {
    if (message?.type === 'ground-award') {
      if (!displayScoring.checked || message.attempt !== attempt || !Number.isInteger(message.team) ||
          typeof message.tap !== 'string' || processedAwards.has(message.tap)) return;
      processedAwards.add(message.tap);
      if (processedAwards.size > 256) processedAwards.delete(processedAwards.values().next().value);
      awardGround(message.team, message.attempt);
      return;
    }
    if (message?.type !== 'ground-ready') return;
    lastViewer = performance.now();
    sendScores(gameNightScores.read('ground-games'), route);
    updateStatus();
  }, ready => {
    online = ready;
    updateStatus();
  });

  onScoresRendered = teams => {
    sendScores(teams);
    updateGroundHost();
  };
  updateStatus();
  setInterval(updateStatus, 3000);
}

function joinGroundRoom() {
  document.body.classList.add('ground-display');
  document.getElementById('ground-guide').hidden = true;
  const sound = groundGet('timer-sound');
  sound.hidden = false;
  timerChime.bind(sound);
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !displayRoomId.test(part))) {
    setGroundStatus('Open the display link from the Ground Games host.');
    return;
  }
  let lastSeen = -Infinity;
  let revision = 0;
  let online = false;
  let remoteState;
  let remoteDeadline;
  let remoteNextAt;
  function paintRemote() {
    if (!remoteState) return;
    showRound({...remoteState,
      scoreAllowed: remoteState.scoreAllowed && performance.now() - lastSeen < 12000 &&
        (remoteDeadline === undefined || timeLeft(remoteDeadline) > 0),
      time: remoteDeadline === undefined ? remoteState.time : timeLeft(remoteDeadline),
      nextIn: remoteNextAt === undefined ? null : timeLeft(remoteNextAt)
    });
  }
  function updateStatus() {
    if (performance.now() - lastSeen < 12000) return;
    setGroundStatus(online ? 'Waiting for the host…' : 'Connecting to the room…');
  }
  const room = openDisplayRoom('ground-games', ...parts, false, message => {
    if (message?.type !== 'ground-scores' || message.revision <= revision) return;
    revision = message.revision;
    lastSeen = performance.now();
    render(message.teams);
    remoteState = message.roundState;
    if (remoteState) {
      timerChime.observe(remoteState.attempt, remoteState.running && remoteState.time > 0, remoteState.expired);
      remoteDeadline = remoteState.running && remoteState.time !== null ? performance.now() + remoteState.time : undefined;
      remoteNextAt = Number.isFinite(remoteState.nextIn) ? performance.now() + remoteState.nextIn : undefined;
      paintRemote();
    }
    setGroundStatus('Live display');
  }, ready => {
    online = ready;
    updateStatus();
  });
  onScoreRequested = team => {
    if (!remoteState?.remoteScore || !remoteState.scoreAllowed) return;
    room.send({type: 'ground-award', team, attempt: remoteState.attempt, tap: crypto.randomUUID()});
  };

  function announce() {
    room.send({type: 'ground-ready'});
    updateStatus();
  }
  announce();
  setInterval(announce, 3000);
  setInterval(paintRemote, 150);
}

if (showingGroundRoom) joinGroundRoom();
else {
  onScoreRequested = awardGround;
  groundRoom.hidden = false;
  timer.addEventListener('change', () => {
    groundGet('ground-duration-setting').hidden = !timer.checked;
    publishGround();
  });
  auto.addEventListener('change', () => {
    nextAt = auto.checked && expired ? performance.now() + 5000 : undefined;
    publishGround();
  });
  displayScoring.addEventListener('change', publishGround);
  groundGet('ground-start').addEventListener('click', () => {
    if (running || (timer.checked && !duration.reportValidity())) return;
    if (timer.checked) void timerChime.enable();
    beginGround();
    publishGround();
  });
  groundGet('ground-stop').addEventListener('click', () => {
    if (running || nextAt !== undefined) endGround(false);
  });
  groundGet('ground-restart').addEventListener('click', () => {
    if (!round || (timer.checked && !duration.reportValidity())) return;
    if (timer.checked) void timerChime.enable();
    beginGround(true);
    publishGround();
  });
  updateGroundHost();
  setInterval(refreshGround, 150);
  document.getElementById('create-ground-room').addEventListener('click', createGroundRoom);
  document.getElementById('copy-ground-link').addEventListener('click', async () => {
    const copyStatus = document.getElementById('ground-copy-status');
    try {
      await navigator.clipboard.writeText(link.value);
      copyStatus.textContent = 'Link copied';
    } catch {
      link.select();
      copyStatus.textContent = 'Copy the selected display link.';
    }
  });
}
