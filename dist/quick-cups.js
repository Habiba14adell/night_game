'use strict';

const get = id => document.getElementById(id);
const stack = get('stack');
const clock = get('cup-clock');
const teamKeys = ['one', 'two'];
const autoRoundDelay = 5000;

const modes = {
  easy: {label: 'Easy', cups: 3, blue: 1},
  medium: {label: 'Medium', cups: 6, blue: 3},
  hard: {label: 'Hard', cups: 10, blue: 5}
};

function patternsFor({cups, blue}) {
  return Array.from({length: 2 ** cups}, (_, index) => index.toString(2).padStart(cups, '0'))
    .filter(pattern => pattern.replaceAll('0', '').length === blue);
}

function renderStack(pattern) {
  stack.replaceChildren();
  const levels = (Math.sqrt(1 + 8 * pattern.length) - 1) / 2;
  stack.dataset.levels = levels;
  for (let level = 1, index = 0; level <= levels; level += 1) {
    const row = document.createElement('div');
    row.className = 'cup-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Row ' + level + ' of ' + levels);
    for (let position = 0; position < level; position += 1, index += 1) {
      const red = pattern[index] === '0';
      const cup = document.createElement('span');
      cup.className = red ? 'cup cup-red' : 'cup cup-blue';
      cup.setAttribute('role', 'img');
      cup.setAttribute('aria-label', red ? 'Red cup' : 'Blue cup');
      cup.textContent = red ? 'R' : 'B';
      row.append(cup);
    }
    stack.append(row);
  }
  stack.hidden = false;
}

function renderClock(time) {
  clock.hidden = time === null;
  clock.dataset.urgent = String(time !== null && Math.ceil(time / 1000) < 10);
  if (time === null) return;
  const seconds = Math.ceil(time / 1000);
  clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function timeLeft(deadline) {
  return Math.max(0, deadline - performance.now());
}

function renderNextRound(deadline) {
  const label = get('next-round-status');
  label.hidden = deadline === null;
  if (deadline === null) return;
  const seconds = Math.ceil(timeLeft(deadline) / 1000);
  label.textContent = seconds ? 'Next stack in ' + seconds + 's' : 'Starting next round…';
}

function setRoomStatus(text) {
  const status = get('room-status');
  if (status.textContent !== text) status.textContent = text;
}

function startCupsHost(next) {
  const scoreScope = 'quick-cups';
  const stop = get('stop-stack');
  const restart = get('restart-stack');
  const difficulty = get('cups-difficulty');
  const timerOption = get('use-timer');
  const autoStart = get('auto-start');
  const displayScoring = get('allow-display-scoring');
  const duration = get('cup-duration');
  const roundStatus = get('round-status');
  const teams = teamKeys.map((key, index) => ({
    index, name: get('team-' + key), points: 0, score: get('score-' + key),
    award: get('award-' + key), fallback: 'Team ' + (index + 1)
  }));
  let pattern;
  let roundMode;
  let round = 0;
  let attempt = 0;
  let inPlay = false;
  let deadline = null;
  let nextAt = null;
  let stoppedTime = null;
  let timedOut = false;
  let room;
  let revision = 0;

  function nameOf(team) {
    return team.name.value.trim() || team.fallback;
  }

  function currentTime() {
    return deadline === null ? stoppedTime : timeLeft(deadline);
  }

  function snapshot() {
    return {
      type: 'cups-state', revision: ++revision, pattern, round, attempt, inPlay,
      displayScoring: displayScoring.checked,
      mode: roundMode ?? difficulty.value, timedOut,
      time: currentTime(), status: roundStatus.textContent,
      nextIn: nextAt === null ? null : timeLeft(nextAt),
      teams: teams.map(team => ({name: nameOf(team), points: team.points}))
    };
  }

  function broadcast() {
    if (room) room.send(snapshot());
  }

  function refreshControls() {
    next.hidden = inPlay;
    stop.hidden = !inPlay && nextAt === null;
    restart.disabled = round === 0;
    difficulty.disabled = inPlay;
    timerOption.disabled = duration.disabled = inPlay;
    teams.forEach(team => { team.award.disabled = !inPlay; });
  }

  function finish(message, expired = false) {
    stoppedTime = currentTime();
    deadline = null;
    inPlay = false;
    timedOut = expired;
    nextAt = expired && autoStart.checked ? performance.now() + autoRoundDelay : null;
    timerChime.observe(round, false, timedOut);
    roundStatus.textContent = message;
    renderClock(stoppedTime);
    renderNextRound(nextAt);
    refreshControls();
    broadcast();
  }

  function refreshTime() {
    if (deadline === null) return;
    const time = currentTime();
    if (time === 0) finish('Time’s up. No point this round.', true);
    else renderClock(time);
  }

  function refresh() {
    refreshTime();
    if (nextAt !== null && timeLeft(nextAt) === 0) {
      nextAt = null;
      if (timerOption.checked && !duration.validity.valid) broadcast();
      else beginRound();
    }
    renderNextRound(nextAt);
    stop.hidden = !inPlay && nextAt === null;
  }

  function awardPoint(team) {
    refreshTime();
    if (!inPlay) return;
    team.points = gameNightScores.addPoints(team.index, 1, scoreScope);
    team.score.value = team.points;
    beginRound();
  }

  function updateTeamLabel(team) {
    team.award.textContent = nameOf(team) + ' finished first';
    team.score.setAttribute('aria-label', nameOf(team) + ' score');
  }

  function syncTeams(saved) {
    teams.forEach(team => {
      team.name.value = saved[team.index].name;
      team.score.value = team.points = saved[team.index].points;
      updateTeamLabel(team);
    });
    broadcast();
  }

  teams.forEach(team => {
    team.name.addEventListener('input', () => {
      gameNightScores.rename(team.index, team.name.value);
      updateTeamLabel(team);
      broadcast();
    });
    team.name.addEventListener('blur', () => { team.name.value = nameOf(team); });
    team.award.addEventListener('click', () => {
      awardPoint(team);
    });
  });
  syncTeams(gameNightScores.read(scoreScope));
  gameNightScores.subscribe(syncTeams, scoreScope);
  displayScoring.addEventListener('change', broadcast);

  difficulty.addEventListener('change', () => {
    const {cups, blue} = modes[difficulty.value];
    get('cup-supply').textContent = 'Each team needs ' + (cups - blue) + ' red cups and ' + blue +
      (blue === 1 ? ' blue cup.' : ' blue cups.');
    broadcast();
  });
  timerOption.addEventListener('change', () => { get('duration-setting').hidden = !timerOption.checked; });
  autoStart.addEventListener('change', () => {
    nextAt = autoStart.checked && timedOut ? performance.now() + autoRoundDelay : null;
    renderNextRound(nextAt);
    refreshControls();
    broadcast();
  });
  next.addEventListener('click', () => {
    if (inPlay || (timerOption.checked && !duration.reportValidity())) return;
    if (timerOption.checked) void timerChime.enable();
    beginRound();
    teams[0].award.focus();
  });
  stop.addEventListener('click', () => {
    refreshTime();
    if (!inPlay && nextAt === null) return;
    finish('Round stopped. No point awarded.');
    next.focus();
  });
  restart.addEventListener('click', () => {
    if (!round || (timerOption.checked && !duration.reportValidity())) return;
    if (timerOption.checked) void timerChime.enable();
    beginRound(true);
  });

  function beginRound(restartRound = false) {
    nextAt = null;
    renderNextRound(nextAt);
    inPlay = true;
    timedOut = false;
    stoppedTime = null;
    deadline = timerOption.checked ? performance.now() + duration.valueAsNumber * 1000 : null;
    if (!restartRound) {
      roundMode = difficulty.value;
      const choices = patternsFor(modes[roundMode]).filter(candidate => candidate !== pattern);
      pattern = choices[Math.floor(Math.random() * choices.length)];
      round += 1;
    }
    attempt += 1;
    get('stack-heading').textContent = 'Round ' + round;
    if (deadline !== null) {
      timerChime.observe(round, true, false);
    }
    get('stack-guide').textContent = 'Copy this stack with your cups.';
    renderStack(pattern);
    renderClock(currentTime());
    next.textContent = 'Next round';
    roundStatus.textContent = 'Award the point to the first team to match the stack.';
    refreshControls();
    broadcast();
  }
  setInterval(refresh, 150);

  get('create-room').addEventListener('click', () => {
    if (!window.crypto?.randomUUID || !crypto.subtle) {
      setRoomStatus('Open the site over HTTPS in a current browser to create a room.');
      return;
    }
    const id = crypto.randomUUID();
    const secret = crypto.randomUUID();
    const url = new URL('quick-cups-display.html', location.href);
    url.hash = id + '.' + secret;
    get('display-link').value = url.href;
    get('open-room').href = url.href;
    get('create-room').hidden = true;
    get('room-link').hidden = false;
    let relayReady = false;
    let lastViewer = -Infinity;

    function showStatus() {
      if (performance.now() - lastViewer < 12000) setRoomStatus('Display connected');
      else if (relayReady) setRoomStatus('Room ready. Open the link on your other screen.');
      else setRoomStatus('Connecting the room for other devices…');
    }

    room = openDisplayRoom('quick-cups', id, secret, true, (message, route) => {
      if (message?.type === 'cups-award') {
        const team = teams[teamKeys.indexOf(message.team)];
        if (displayScoring.checked && message.round === round && message.attempt === attempt && team) awardPoint(team);
        return;
      }
      if (message?.type !== 'cups-ready') return;
      lastViewer = performance.now();
      room.send(snapshot(), route);
      showStatus();
    }, ready => {
      relayReady = ready;
      showStatus();
    });
    showStatus();
    setInterval(showStatus, 3000);
  });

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
}

function startCupsDisplay() {
  timerChime.bind(get('timer-sound'));
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !displayRoomId.test(part))) {
    setRoomStatus('Open the display link from the Quick Cups host.');
    return;
  }
  const [id, secret] = parts;
  let revision = 0;
  let shownPattern;
  let deadline = null;
  let nextAt = null;
  let relayReady = false;
  let lastSeen = -Infinity;
  let round = 0;
  let attempt;
  const scoreButtons = teamKeys.map(key => get('award-' + key));

  function allowScoring(allowed) {
    get('display-score-hint').hidden = !allowed;
    scoreButtons.forEach(button => { button.disabled = !allowed; });
  }

  function showStatus() {
    if (performance.now() - lastSeen < 12000) return;
    allowScoring(false);
    setRoomStatus(relayReady ? 'Waiting for the host…' : 'Connecting to the room…');
  }

  function receive(state) {
    if (state?.type !== 'cups-state' || state.revision <= revision) return;
    revision = state.revision;
    round = state.round;
    attempt = state.attempt;
    lastSeen = performance.now();
    timerChime.observe(state.round, state.inPlay && state.time > 0, state.timedOut === true);
    setRoomStatus('Live display');
    if (state.pattern && state.pattern !== shownPattern) {
      shownPattern = state.pattern;
      renderStack(state.pattern);
    }
    get('stack-heading').textContent = state.round ? 'Round ' + state.round : 'Ready to stack?';
    const mode = modes[state.mode] ?? modes.medium;
    get('display-difficulty').textContent = mode.label + ' · ' + mode.cups + ' cups';
    const status = state.round ? state.status : 'Waiting for the host to start.';
    if (get('round-status').textContent !== status) get('round-status').textContent = status;
    const canScore = state.displayScoring === true && state.inPlay;
    allowScoring(canScore);
    teamKeys.forEach((key, index) => {
      const team = state.teams[index];
      get('name-' + key).textContent = team.name;
      get('score-' + key).textContent = team.points;
      const label = canScore ? team.name + ' finished first. Score ' : team.name + ', score ';
      scoreButtons[index].setAttribute('aria-label', label + team.points);
    });
    deadline = state.inPlay && state.time !== null ? performance.now() + state.time : null;
    nextAt = Number.isFinite(state.nextIn) ? performance.now() + state.nextIn : null;
    renderClock(state.time);
    renderNextRound(nextAt);
  }

  const room = openDisplayRoom('quick-cups', id, secret, false, receive, ready => {
    relayReady = ready;
    showStatus();
  });
  scoreButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (!button.disabled) room.send({type: 'cups-award', round, attempt, team: teamKeys[index]});
    });
  });
  const announce = () => {
    room.send({type: 'cups-ready'});
    showStatus();
  };
  announce();
  setInterval(announce, 3000);
  setInterval(() => {
    if (deadline !== null) renderClock(timeLeft(deadline));
    renderNextRound(nextAt);
  }, 150);
}

const next = get('next-stack');
if (next) startCupsHost(next);
else startCupsDisplay();
