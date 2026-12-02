'use strict';

const categories = [
  ['Girl name', 'اسم بنت'], ['Boy / man name', 'اسم ولد'], ['Object', 'جماد'],
  ['Animal', 'حيوان'], ['Country', 'بلد'], ['Plant', 'نبات'],
  ['Food', 'أكل'], ['City', 'مدينة']
];
const alphabets = { en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ar: 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' };
const defaultDuration = 30000;
const autoRoundDelay = 5000;
const maxTeams = 4;
const displayPage = new URL('display.html', document.currentScript.src);
const get = id => document.getElementById(id);
const setConnection = message => { get('connection').textContent = message; };

function openLocalChannel(id, secret) {
  if (!window.BroadcastChannel) return null;
  return new BroadcastChannel('stop-room-' + id + '.' + secret);
}

function draw(options, previous) {
  const available = [...options].filter(option => option !== previous);
  return available[Math.floor(Math.random() * available.length)];
}

function remaining(deadline) {
  return Math.max(0, deadline - performance.now());
}

function renderClock(ms) {
  const seconds = Math.ceil(ms / 1000);
  const clock = get('clock');
  clock.dataset.urgent = String(seconds < 10);
  clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function renderRound(round, time, nextIn = null) {
  get('letter').textContent = round.letter || '—';
  get('letter').lang = round.language || 'en';
  const category = categories[round.category];
  get('category').textContent = category?.[0] || 'Category';
  get('category-ar').textContent = category?.[1] || '';
  let label = 'Waiting for the host';
  if (round.number) {
    const status = round.stopped ? 'Round stopped' : time ? 'In play' : 'Time’s up';
    label = 'Round ' + round.number + ' · ' + status;
    if (nextIn !== null) label += nextIn > 0
      ? ' · Next round in ' + Math.ceil(nextIn / 1000) + 's'
      : ' · Starting next round…';
  }
  if (get('round-status').textContent !== label) get('round-status').textContent = label;
  renderClock(time);
}

function teamRow(tag = 'div') {
  const row = document.createElement(tag);
  row.className = 'team';
  get('scores').append(row);
  return row;
}

function startHost() {
  const scoreScope = 'stop-its-complete';
  const teams = [];
  const updateScores = [];
  const scoringOption = get('allow-display-scoring');
  const processedTaps = new Set();
  const durationInput = get('duration');
  const autoStart = get('auto-start');
  const selectedDuration = () => durationInput.validity.valid ? durationInput.valueAsNumber * 1000 : defaultDuration;
  let round = { number: 0 };
  let attempt = 0;
  let deadline = 0;
  let stoppedTime = 0;
  let localChannel;
  let relay;
  let relayReady = false;
  let sequence = 0;
  const displays = new Map();
  let lastSecond;
  let nextAt;
  let lastNextSecond;
  const currentTime = () => !round.number ? selectedDuration() : round.stopped ? stoppedTime : remaining(deadline);
  const nextRoundIn = () => nextAt === undefined ? null : remaining(nextAt);
  const snapshot = () => ({
    type: 'round-state', sequence: ++sequence, round, teams, time: currentTime(),
    displayScoring: scoringOption.checked, nextIn: nextRoundIn()
  });

  function roomStatus() {
    const count = displays.size;
    if (count) {
      setConnection(count === 1 ? '1 display connected' : count + ' displays connected');
    } else if (relayReady) {
      setConnection('Room ready. Open the link on your other screen.');
    } else {
      setConnection('Waiting for the relay. A tab in this browser can still join.');
    }
  }

  function broadcast() {
    const state = snapshot();
    localChannel?.postMessage(state);
    relay?.send(state);
  }

  scoringOption.addEventListener('change', broadcast);

  function changeScore(index, delta) {
    const team = teams[index];
    team.score = gameNightScores.addPoints(index, delta, scoreScope);
    updateScores[index]();
    if (delta > 0 && round.number && !round.stopped && currentTime() > 0) beginRound();
    else broadcast();
  }

  function refresh() {
    const time = currentTime();
    const running = !!round.number && !round.stopped && time > 0;
    const expired = !!round.number && !round.stopped && time === 0;
    timerChime.observe(round.number, running, expired);
    if (expired && autoStart.checked && durationInput.validity.valid) {
      nextAt ??= performance.now() + autoRoundDelay;
      if (nextRoundIn() === 0) {
        beginRound();
        return;
      }
    } else {
      nextAt = undefined;
    }
    const nextIn = nextRoundIn();
    const nextSecond = nextIn === null ? null : Math.ceil(nextIn / 1000);
    const second = Math.ceil(time / 1000);
    renderRound(round, time, nextIn);
    durationInput.disabled = get('language').disabled = running;
    get('start').disabled = running || !durationInput.validity.valid;
    get('stop').disabled = !running && nextIn === null;
    get('restart').disabled = !round.number || !durationInput.validity.valid;
    if (second !== lastSecond || nextSecond !== lastNextSecond) {
      lastSecond = second;
      lastNextSecond = nextSecond;
      broadcast();
    }
  }

  function addTeam() {
    if (teams.length >= maxTeams) return;
    const index = teams.length;
    const saved = gameNightScores.read(scoreScope)[index];
    const team = { name: saved.name, score: saved.points };
    teams.push(team);
    const row = teamRow();
    const name = document.createElement('input');
    name.value = team.name;
    name.maxLength = 24;
    name.dir = 'auto';
    name.setAttribute('aria-label', 'Team ' + (index + 1) + ' name');
    name.addEventListener('input', () => {
      gameNightScores.rename(index, name.value);
      team.name = name.value.trim() || 'Team ' + (index + 1);
      broadcast();
    });
    name.addEventListener('blur', () => { name.value = team.name; });
    const score = document.createElement('strong');
    score.textContent = team.score;
    const button = (label, delta) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = label;
      control.setAttribute('aria-label', (delta < 0 ? 'Subtract' : 'Add') + ' one point for team ' + (index + 1));
      control.addEventListener('click', () => changeScore(index, delta));
      return control;
    };
    const minus = button('−', -1);
    minus.className = 'secondary';
    minus.disabled = team.score === 0;
    updateScores.push(() => {
      score.textContent = team.score;
      minus.disabled = team.score === 0;
      if (document.activeElement !== name) name.value = team.name;
    });
    row.append(name, minus, score, button('+', 1));
    return name;
  }

  const addTeamButton = get('add-team');
  function syncTeams(saved) {
    while (teams.length < saved.length) addTeam();
    saved.forEach((team, index) => {
      teams[index].name = team.name;
      teams[index].score = team.points;
      updateScores[index]();
    });
    addTeamButton.disabled = teams.length === maxTeams;
    addTeamButton.textContent = addTeamButton.disabled ? 'Maximum of four teams' : 'Add team';
    broadcast();
  }
  addTeamButton.addEventListener('click', () => {
    gameNightScores.addTeam();
    syncTeams(gameNightScores.read(scoreScope));
    get('scores').lastElementChild?.querySelector('input')?.focus();
  });
  syncTeams(gameNightScores.read(scoreScope));
  gameNightScores.subscribe(syncTeams, scoreScope);

  durationInput.addEventListener('input', refresh);
  autoStart.addEventListener('change', refresh);

  get('start').addEventListener('click', () => {
    if (!durationInput.validity.valid || (round.number && !round.stopped && currentTime() > 0)) return;
    void timerChime.enable();
    beginRound();
  });

  function beginRound(restart = false) {
    if (!restart) {
      const language = get('language').value;
      round = {
        number: round.number + 1,
        language,
        letter: draw(alphabets[language], round.letter),
        category: draw(categories.keys(), round.category)
      };
    }
    round = {...round, stopped: false, attempt: ++attempt};
    deadline = performance.now() + selectedDuration();
    lastSecond = undefined;
    refresh();
  }

  get('stop').addEventListener('click', () => {
    stoppedTime = currentTime();
    if (!round.number || round.stopped || (stoppedTime === 0 && nextAt === undefined)) return;
    round.stopped = true;
    lastSecond = undefined;
    refresh();
  });
  get('restart').addEventListener('click', () => {
    if (!round.number || !durationInput.reportValidity()) return;
    void timerChime.enable();
    beginRound(true);
  });

  get('create').addEventListener('click', () => {
    if (!window.crypto?.randomUUID || !window.crypto.subtle) {
      setConnection('Open the site over HTTPS in a current browser to create a room.');
      return;
    }
    const id = crypto.randomUUID();
    const secret = crypto.randomUUID();
    const url = new URL(displayPage);
    url.hash = id + '.' + secret;
    get('link').value = url.href;
    get('open-display').href = url.href;
    get('create').hidden = true;
    get('share').hidden = get('controls').hidden = false;

    function receive(message, transport) {
      if (message?.type === 'score-tap') {
        const {team, tap} = message;
        if (!scoringOption.checked || message.round !== round.number || message.attempt !== round.attempt ||
            !Number.isInteger(team) || team < 0 || team >= teams.length ||
            typeof tap !== 'string' || tap.length !== 36 || processedTaps.has(tap)) return;
        processedTaps.add(tap);
        if (processedTaps.size > 256) processedTaps.delete(processedTaps.values().next().value);
        changeScore(team, 1);
        return;
      }
      if (message?.type !== 'display-ready' || typeof message.id !== 'string' || message.id.length !== 36) return;
      displays.set(message.id, performance.now());
      transport?.send(snapshot());
      roomStatus();
    }

    localChannel = openLocalChannel(id, secret);
    if (localChannel) {
      const local = {send: state => localChannel.postMessage(state)};
      localChannel.onmessage = ({data}) => receive(data, local);
    }
    relay = openRoomRelay(id, secret, true, message => receive(message, relay), ready => {
      relayReady = ready;
      roomStatus();
    });
    roomStatus();
    setInterval(() => {
      const cutoff = performance.now() - 12000;
      for (const [display, seen] of displays) {
        if (seen < cutoff) displays.delete(display);
      }
      roomStatus();
    }, 3000);
  });

  get('copy').addEventListener('click', async () => {
    const link = get('link');
    try {
      await navigator.clipboard.writeText(link.value);
      get('copy-status').textContent = 'Link copied';
    } catch {
      link.select();
      get('copy-status').textContent = 'Select and copy the display link.';
    }
  });

  refresh();
  setInterval(refresh, 150);
}

function startDisplay() {
  timerChime.bind(get('timer-sound'));
  const parts = location.hash.slice(1).split('.');
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  if (parts.length !== 2 || parts.some(part => !uuid.test(part))) {
    setConnection('Open the display link from the host’s phone.');
    return;
  }
  const [id, secret] = parts;
  const retry = get('retry');
  const cards = [];
  function addScoreCard(index) {
    const row = teamRow('button');
    row.type = 'button';
    row.disabled = true;
    const name = document.createElement('span');
    name.dir = 'auto';
    const score = document.createElement('strong');
    row.append(name, score);
    row.addEventListener('click', () => {
      if (!row.disabled) send({type: 'score-tap', round: round.number, attempt: round.attempt, team: index, tap: crypto.randomUUID()});
    });
    const card = { row, name, score };
    cards.push(card);
    return card;
  }
  let round;
  let time = defaultDuration;
  let deadline;
  let nextDeadline;
  let lastSequence = 0;
  let lastState = -Infinity;
  let relayReady = false;
  const localChannel = openLocalChannel(id, secret);
  const hello = {type: 'display-ready', id: crypto.randomUUID()};
  if (localChannel) localChannel.onmessage = ({data}) => receive(data);
  const relay = openRoomRelay(id, secret, false, receive, ready => {
    relayReady = ready;
    connectionStatus();
  });

  function receive(state) {
    if (state?.type !== 'round-state' || !Number.isSafeInteger(state.sequence) || state.sequence <= lastSequence) return;
    lastSequence = state.sequence;
    lastState = performance.now();
    retry.hidden = true;
    setConnection('Live display');
    round = state.round;
    time = state.time;
    timerChime.observe(round.number, !!round.number && !round.stopped && time > 0,
      !!round.number && !round.stopped && time === 0);
    const canScore = state.displayScoring === true;
    get('tap-to-score').hidden = !canScore;
    deadline = round.number && !round.stopped ? performance.now() + time : undefined;
    nextDeadline = Number.isFinite(state.nextIn) ? performance.now() + state.nextIn : undefined;
    state.teams.forEach((team, index) => {
      const card = cards[index] ?? addScoreCard(index);
      card.name.textContent = team.name;
      card.score.textContent = team.score;
      card.row.disabled = !canScore;
      card.row.setAttribute('aria-label', canScore ? 'Add one point for ' + team.name + ', score ' + team.score : team.name + ', score ' + team.score);
    });
    paint();
  }

  function paint() {
    if (round) renderRound(round, deadline === undefined ? time : remaining(deadline),
      nextDeadline === undefined ? null : remaining(nextDeadline));
  }

  function connectionStatus() {
    if (performance.now() - lastState < 12000) return;
    get('tap-to-score').hidden = true;
    cards.forEach(card => { card.row.disabled = true; });
    setConnection(relayReady ? 'Waiting for the host. Keep its room page open.' : 'Connecting to the room relay.');
  }

  function send(message) {
    localChannel?.postMessage(message);
    relay?.send(message);
  }

  function announce() {
    send(hello);
    connectionStatus();
  }

  retry.addEventListener('click', announce);
  setTimeout(() => {
    if (!Number.isFinite(lastState)) retry.hidden = false;
  }, 8000);
  announce();
  setInterval(() => {
    announce();
    if (performance.now() - lastState >= 12000) retry.hidden = false;
  }, 3000);
  setInterval(paint, 150);
}

if (document.body.dataset.page === 'host') startHost();
else startDisplay();

