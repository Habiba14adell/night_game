'use strict';

const categories = [
  ['Girl name', 'اسم بنت'], ['Boy / man name', 'اسم ولد'], ['Object', 'جماد'],
  ['Animal', 'حيوان'], ['Country', 'بلد'], ['Plant', 'نبات'],
  ['Food', 'أكل'], ['City', 'مدينة']
];
const alphabets = { en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ar: 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' };
const defaultDuration = 30000;
const displayPage = new URL('display.html', document.currentScript.src);
const get = id => document.getElementById(id);
const setConnection = message => { get('connection').textContent = message; };

function draw(options, previous) {
  const available = [...options].filter(option => option !== previous);
  return available[Math.floor(Math.random() * available.length)];
}

function remaining(deadline) {
  return Math.max(0, deadline - performance.now());
}

function renderClock(ms) {
  const seconds = Math.ceil(ms / 1000);
  get('clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function renderRound(round, time) {
  get('letter').textContent = round.letter || '—';
  get('letter').lang = round.language || 'en';
  const category = categories[round.category];
  get('category').textContent = category?.[0] || 'Category';
  get('category-ar').textContent = category?.[1] || '';
  let label = 'Waiting for the host';
  if (round.number) {
    const status = round.stopped ? 'Round stopped' : time ? 'In play' : 'Time’s up';
    label = 'Round ' + round.number + ' · ' + status;
  }
  if (get('round-status').textContent !== label) get('round-status').textContent = label;
  renderClock(time);
}

function teamRow() {
  const row = document.createElement('div');
  row.className = 'team';
  get('scores').append(row);
  return row;
}

function startHost() {
  const teams = [{ name: 'Team 1', score: 0 }, { name: 'Team 2', score: 0 }];
  const displays = new Set();
  const durationInput = get('duration');
  const selectedDuration = () => durationInput.validity.valid ? durationInput.valueAsNumber * 1000 : defaultDuration;
  let round = { number: 0 };
  let deadline = 0;
  let stoppedTime = 0;
  let room;
  let roomReady = false;
  let lastSecond;
  const currentTime = () => !round.number ? selectedDuration() : round.stopped ? stoppedTime : remaining(deadline);
  const snapshot = () => ({ type: 'round-state', round, teams, time: currentTime() });

  function roomStatus() {
    const count = displays.size;
    if (!roomReady) {
      setConnection('Room connection interrupted. Reconnecting…');
    } else if (count) {
      setConnection(count === 1 ? '1 display connected' : count + ' displays connected');
    } else {
      setConnection('Room ready. Open the link on your other screen.');
    }
  }

  function send(connection, state) {
    try {
      if (connection.open) connection.send(state);
    } catch {
      displays.delete(connection);
      connection.close();
      roomStatus();
    }
  }

  function broadcast() {
    const state = snapshot();
    displays.forEach(connection => send(connection, state));
  }

  function refresh() {
    const time = currentTime();
    const running = !!round.number && !round.stopped && time > 0;
    const second = Math.ceil(time / 1000);
    renderRound(round, time);
    durationInput.disabled = get('language').disabled = running;
    get('start').disabled = running || !durationInput.validity.valid;
    get('stop').disabled = !running;
    if (second !== lastSecond) {
      lastSecond = second;
      broadcast();
    }
  }

  teams.forEach((team, index) => {
    const row = teamRow();
    const name = document.createElement('input');
    name.value = team.name;
    name.maxLength = 24;
    name.dir = 'auto';
    name.setAttribute('aria-label', 'Team ' + (index + 1) + ' name');
    name.addEventListener('input', () => {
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
      control.addEventListener('click', () => {
        team.score = Math.max(0, team.score + delta);
        score.textContent = team.score;
        minus.disabled = team.score === 0;
        broadcast();
      });
      return control;
    };
    const minus = button('−', -1);
    minus.className = 'secondary';
    minus.disabled = true;
    row.append(name, minus, score, button('+', 1));
  });

  durationInput.addEventListener('input', refresh);

  get('start').addEventListener('click', () => {
    if (!durationInput.validity.valid || (round.number && !round.stopped && currentTime() > 0)) return;
    const language = get('language').value;
    round = {
      number: round.number + 1,
      language,
      letter: draw(alphabets[language], round.letter),
      category: draw(categories.keys(), round.category),
      stopped: false
    };
    deadline = performance.now() + selectedDuration();
    lastSecond = undefined;
    refresh();
  });

  get('stop').addEventListener('click', () => {
    stoppedTime = currentTime();
    if (!round.number || round.stopped || stoppedTime === 0) return;
    round.stopped = true;
    lastSecond = undefined;
    refresh();
  });

  get('create').addEventListener('click', () => {
    if (!window.Peer || !window.crypto?.randomUUID) {
      setConnection('Room service unavailable. Open the site over HTTPS in a WebRTC-capable browser.');
      return;
    }
    const create = get('create');
    create.disabled = true;
    setConnection('Creating room…');
    const id = crypto.randomUUID();
    const secret = crypto.randomUUID();
    const peer = new Peer(id);
    room = peer;
    const startup = setTimeout(() => {
      if (room === peer && !roomReady) release();
    }, 12000);

    function release() {
      clearTimeout(startup);
      room = undefined;
      peer.destroy();
      create.disabled = false;
      setConnection('Couldn’t create the room. Try again.');
    }

    peer.on('open', () => {
      if (room !== peer) return;
      clearTimeout(startup);
      roomReady = true;
      const url = new URL(displayPage);
      url.hash = id + '.' + secret;
      get('link').value = url.href;
      get('open-display').href = url.href;
      create.hidden = true;
      get('share').hidden = get('controls').hidden = false;
      roomStatus();
    });

    peer.on('connection', connection => {
      if (connection.metadata?.secret !== secret) {
        connection.close();
        return;
      }
      connection.on('open', () => {
        displays.add(connection);
        send(connection, snapshot());
        roomStatus();
      });
      const remove = () => {
        displays.delete(connection);
        roomStatus();
      };
      connection.on('close', remove);
      connection.on('error', () => {
        remove();
        connection.close();
      });
    });

    let reconnectTimer;
    function reconnect() {
      roomReady = false;
      roomStatus();
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        if (room === peer && peer.disconnected && !peer.destroyed) peer.reconnect();
      }, 2000);
    }
    peer.on('disconnected', () => { if (room === peer) reconnect(); });
    peer.on('error', error => {
      if (room !== peer) return;
      if (!create.hidden) release();
      else if (peer.destroyed) setConnection('Room service disconnected. Reload the host page to create a new room.');
      else if (peer.disconnected) reconnect();
    });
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
  const parts = location.hash.slice(1).split('.');
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  if (parts.length !== 2 || parts.some(part => !uuid.test(part))) {
    setConnection('Open the display link from the host’s phone.');
    return;
  }
  const [id, secret] = parts;
  const retry = get('retry');
  const cards = Array.from({length: 2}, () => {
    const row = teamRow();
    const name = document.createElement('span');
    name.dir = 'auto';
    const score = document.createElement('strong');
    row.append(name, score);
    return { name, score };
  });
  let peer;
  let timeout;
  let round;
  let time = defaultDuration;
  let deadline;

  function paint() {
    if (round) renderRound(round, deadline === undefined ? time : remaining(deadline));
  }

  function connect() {
    if (!window.Peer) {
      setConnection('Room service unavailable. Reload the display page to try again.');
      return;
    }
    retry.hidden = true;
    setConnection('Connecting to the room…');
    const client = new Peer();
    peer = client;

    function disconnected() {
      if (peer !== client) return;
      clearTimeout(timeout);
      peer = undefined;
      client.destroy();
      setConnection('Display disconnected. Check the host phone and reconnect.');
      retry.hidden = false;
    }

    timeout = setTimeout(disconnected, 12000);
    client.on('error', disconnected);
    client.on('open', () => {
      const connection = client.connect(id, {
        metadata: { secret }, serialization: 'json', reliable: true
      });
      if (!connection) {
        disconnected();
        return;
      }
      connection.on('close', disconnected);
      connection.on('error', disconnected);
      connection.on('data', state => {
        if (peer !== client || state?.type !== 'round-state') return;
        clearTimeout(timeout);
        setConnection('Live display');
        round = state.round;
        time = state.time;
        deadline = round.number && !round.stopped ? performance.now() + time : undefined;
        state.teams.forEach((team, index) => {
          cards[index].name.textContent = team.name;
          cards[index].score.textContent = team.score;
        });
        paint();
      });
    });
  }

  retry.addEventListener('click', connect);
  connect();
  setInterval(paint, 150);
}

if (document.body.dataset.page === 'host') startHost();
else startDisplay();

