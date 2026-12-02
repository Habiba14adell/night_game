'use strict';

const prompts = [
  ["Brushing your teeth","بتغسل سنانك"],
  ["Walking like a penguin","بتمشي زي البطريق"],
  ["Taking a selfie","بتاخد سيلفي"],
  ["Making popcorn","بتعمل فشار"],
  ["Looking for your glasses","بتدور على نضارتك"],
  ["Opening a stuck jar","بتحاول تفتح برطمان مش راضي يفتح"],
  ["Riding a bicycle","بتركب عجلة"],
  ["Chasing a mosquito","بتجري ورا ناموسة"],
  ["Building a sandcastle","بتبني قلعة من الرمل"],
  ["Carrying a very heavy bag","شايل شنطة تقيلة أوي"],
  ["Trying on shoes that are too small","بتجرب جزمة ضيقة عليك"],
  ["Playing the drums","بتعزف على الطبول"],
  ["Catching a butterfly","بتحاول تمسك فراشة"],
  ["Watering a plant","بتسقي زرعة"],
  ["Wrapping a present","بتغلف هدية"],
  ["Playing goalkeeper","بتلعب حارس مرمى"],
  ["Walking against strong wind","بتمشي عكس الهوا الشديد"],
  ["Eating a lemon","بتاكل ليمونة"],
  ["Looking through binoculars","بتبص بمنظار"],
  ["Trying to catch a falling balloon","بتحاول تلحق بالونة وهي بتقع"]
];

const get = id => document.getElementById(id);
const teamIndexes = [0, 1];
const timeLeft = deadline => Math.max(0, deadline - performance.now());
const defaultTeam = index => 'Team ' + (index + 1);

function roomStatus(message) {
  if (get('room-status').textContent !== message) get('room-status').textContent = message;
}

function renderClock(time) {
  const clock = get('clock');
  clock.hidden = time === null;
  if (time === null) return;
  const seconds = Math.ceil(time / 1000);
  clock.dataset.urgent = String(seconds < 10);
  clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function renderRound(state) {
  get('stage-message').textContent = state.phase === 'running' ? 'Act it out!' : 'Ready to act?';
  get('round-status').textContent = state.round ? 'Round ' + state.round + ' · ' + state.status : 'Waiting to start';
  state.teams.forEach((team, index) => {
    get('name-' + index).textContent = team.name;
    get('score-' + index).textContent = team.points;
  });
  renderClock(state.time);
}

function startHost() {
  get('host').hidden = false;
  const language = get('language');
  const duration = get('duration');
  const start = get('start');
  const state = {
    round: 0, status: '', phase: 'ready',
    teams: teamIndexes.map(index => ({name: defaultTeam(index), points: 0}))
  };
  let deadline;
  let remaining = null;
  let room;
  let revision = 0;
  let deck = [];
  let previous;
  const prompt = get('prompt');
  const reveal = get('reveal');

  function showPrompt(visible) {
    prompt.hidden = !visible;
    reveal.textContent = visible ? 'Hide private prompt' : 'Reveal private prompt';
    reveal.setAttribute('aria-expanded', String(visible));
  }

  reveal.addEventListener('click', () => {
    if (state.phase === 'running') showPrompt(prompt.hidden);
  });

  function snapshot() {
    return {...state, type: 'act-state', revision: ++revision,
      time: state.phase === 'running' ? timeLeft(deadline) : remaining};
  }

  function refresh() {
    const view = snapshot();
    renderRound(view);
    room?.send(view);
    const running = state.phase === 'running';
    language.disabled = duration.disabled = start.disabled = running;
    reveal.disabled = !running;
    teamIndexes.forEach(index => { get('award-' + index).disabled = !running; });
  }

  function finish(phase, status) {
    remaining = timeLeft(deadline);
    state.phase = phase;
    showPrompt(false);
    prompt.textContent = '';
    state.status = status;
    timerChime.observe(state.round, false, phase === 'expired');
    refresh();
  }

  function tick() {
    if (state.phase !== 'running') return;
    const time = timeLeft(deadline);
    if (time === 0) finish('expired', 'Time’s up');
    else renderClock(time);
  }

  start.addEventListener('click', () => {
    if (state.phase === 'running' || !duration.reportValidity()) return;
    if (!deck.length) deck = prompts.map((_, index) => index);
    const options = deck.filter(index => index !== previous);
    previous = options[Math.floor(Math.random() * options.length)];
    deck = deck.filter(index => index !== previous);
    prompt.lang = language.value;
    prompt.textContent = prompts[previous][language.value === 'ar' ? 1 : 0];
    showPrompt(false);
    state.round += 1;
    state.phase = 'running';
    state.status = 'Guess before time runs out';
    deadline = performance.now() + duration.valueAsNumber * 1000;
    void timerChime.enable();
    timerChime.observe(state.round, true, false);
    refresh();
  });

  teamIndexes.forEach(index => {
    const input = get('team-' + index);
    const award = get('award-' + index);
    input.addEventListener('input', () => {
      state.teams[index].name = input.value.trim() || defaultTeam(index);
      award.textContent = state.teams[index].name + ' guessed it';
      refresh();
    });
    award.addEventListener('click', () => {
      tick();
      if (state.phase !== 'running') return;
      const team = state.teams[index];
      team.points += 1;
      finish('scored', team.name + ' guessed it and gets 1 point.');
      start.focus();
    });
  });

  get('create').addEventListener('click', () => {
    if (!window.crypto?.randomUUID || !crypto.subtle) {
      roomStatus('Open the site over HTTPS to create a room.');
      return;
    }
    const id = crypto.randomUUID();
    const key = crypto.randomUUID();
    const link = new URL(location.href);
    link.hash = id + '.' + key;
    get('link').value = link.href;
    get('open').href = link.href;
    get('create').hidden = true;
    get('share').hidden = false;
    let lastViewer = -Infinity;
    let online = false;
    function status() {
      if (performance.now() - lastViewer < 12000) roomStatus('Display connected');
      else roomStatus(online ? 'Room ready. Open the display link.' : 'Connecting the room for other devices…');
    }
    room = openDisplayRoom('act-it-out', id, key, true, (message, route) => {
      if (message?.type !== 'act-ready') return;
      lastViewer = performance.now();
      tick();
      room.send(snapshot(), route);
      status();
    }, ready => { online = ready; status(); });
    status();
    setInterval(status, 3000);
  });

  get('copy').addEventListener('click', async () => {
    const link = get('link');
    try {
      await navigator.clipboard.writeText(link.value);
      get('copy-status').textContent = 'Link copied';
    } catch {
      link.select();
      get('copy-status').textContent = 'Copy the selected link.';
    }
  });
  setInterval(tick, 100);
}

function startDisplay() {
  document.body.classList.add('find-display');
  const sound = get('timer-sound');
  sound.hidden = false;
  timerChime.bind(sound);
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !displayRoomId.test(part))) {
    roomStatus('Open the display link from the host.');
    return;
  }
  let revision = 0;
  let deadline;
  let lastSeen = -Infinity;
  let online = false;
  function status() {
    if (performance.now() - lastSeen < 12000) return;
    roomStatus(online ? 'Waiting for the host…' : 'Connecting to the room…');
  }
  const room = openDisplayRoom('act-it-out', ...parts, false, state => {
    if (state?.type !== 'act-state' || state.revision <= revision) return;
    revision = state.revision;
    lastSeen = performance.now();
    roomStatus('Live display');
    timerChime.observe(state.round, state.phase === 'running' && state.time > 0, state.phase === 'expired');
    deadline = state.phase === 'running' ? performance.now() + state.time : undefined;
    renderRound(state);
  }, ready => { online = ready; status(); });
  function announce() {
    room.send({type: 'act-ready'});
    status();
  }
  announce();
  setInterval(announce, 3000);
  setInterval(() => {
    if (deadline !== undefined) renderClock(timeLeft(deadline));
  }, 100);
}

if (location.hash) startDisplay();
else startHost();
