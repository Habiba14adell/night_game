'use strict';

const clues = [
  ['Something blue that fits in your pocket', 'حاجة زرقا تدخل في جيبك'],
  ['Something with a zipper', 'حاجة فيها سوستة'],
  ['Something soft you can hold in one hand', 'حاجة طرية تقدر تمسكها بإيد واحدة'],
  ['Something with stripes', 'حاجة عليها خطوط'],
  ['Something you use to write', 'حاجة بتستخدمها عشان تكتب'],
  ['Something made of paper with a picture on it', 'حاجة من ورق وعليها صورة'],
  ['Something yellow that is smaller than your hand', 'حاجة صفرا أصغر من كف إيدك'],
  ['Something round with no corners', 'حاجة مدورة من غير زوايا'],
  ['Something you wear when it’s cold', 'حاجة بتلبسها لما الجو يبقى برد'],
  ['Something with a number on it', 'حاجة مكتوب عليها رقم'],
  ['Something you can fold', 'حاجة ينفع تتني'],
  ['Something with a button', 'حاجة فيها زرار'],
  ['Something green that is smaller than a book', 'حاجة خضرا أصغر من كتاب'],
  ['Something that has a handle', 'حاجة ليها إيد تمسكها منها'],
  ['Something with a lid', 'حاجة ليها غطا'],
  ['Something you can erase with', 'حاجة تقدر تمسح بيها الكتابة'],
  ['Something with two different colors', 'حاجة فيها لونين مختلفين'],
  ['Something with a pocket', 'حاجة فيها جيب']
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
  const clue = get('clue');
  clue.textContent = state.clue || 'Ready to look?';
  clue.lang = state.language || 'en';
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
    round: 0, clue: '', status: '', phase: 'ready',
    teams: teamIndexes.map(index => ({name: defaultTeam(index), points: 0}))
  };
  let deadline;
  let remaining = null;
  let room;
  let revision = 0;
  let deck = [];
  let previous;

  function snapshot() {
    return {...state, type: 'find-state', revision: ++revision,
      time: state.phase === 'running' ? timeLeft(deadline) : remaining};
  }

  function refresh() {
    const view = snapshot();
    renderRound(view);
    room?.send(view);
    const running = state.phase === 'running';
    language.disabled = duration.disabled = start.disabled = running;
    teamIndexes.forEach(index => { get('award-' + index).disabled = !running; });
  }

  function finish(phase, status) {
    remaining = timeLeft(deadline);
    state.phase = phase;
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
    if (!deck.length) deck = clues.map((_, index) => index);
    const options = deck.filter(index => index !== previous);
    previous = options[Math.floor(Math.random() * options.length)];
    deck = deck.filter(index => index !== previous);
    state.language = language.value;
    state.clue = clues[previous][state.language === 'ar' ? 1 : 0];
    state.round += 1;
    state.phase = 'running';
    state.status = 'Find it!';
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
      award.textContent = state.teams[index].name + ' found it';
      refresh();
    });
    award.addEventListener('click', () => {
      tick();
      if (state.phase !== 'running') return;
      const team = state.teams[index];
      team.points += 1;
      finish('scored', team.name + ' found it and gets 1 point.');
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
    room = openDisplayRoom('find-it-fast', id, key, true, (message, route) => {
      if (message?.type !== 'find-ready') return;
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
  const room = openDisplayRoom('find-it-fast', ...parts, false, state => {
    if (state?.type !== 'find-state' || state.revision <= revision) return;
    revision = state.revision;
    lastSeen = performance.now();
    roomStatus('Live display');
    timerChime.observe(state.round, state.phase === 'running' && state.time > 0, state.phase === 'expired');
    deadline = state.phase === 'running' ? performance.now() + state.time : undefined;
    renderRound(state);
  }, ready => { online = ready; status(); });
  function announce() {
    room.send({type: 'find-ready'});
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
