'use strict';

function startPromptGame({id: gameId, prefix, privatePrompt, action, prompts}) {
  const get = id => document.getElementById(id);
  const teamIndexes = [0, 1];
  const timeLeft = deadline => Math.max(0, deadline - performance.now());
  const defaultTeam = index => 'Team ' + (index + 1);
  const autoDelay = 5000;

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
    if (privatePrompt) {
      get('stage-message').textContent = state.phase === 'running' ? 'Act it out!' : 'Ready to act?';
    } else {
      get('clue').textContent = state.clue || 'Ready to look?';
      get('clue').lang = state.language || 'en';
    }
    get('round-status').textContent = state.round ? 'Round ' + state.round + ' · ' + state.status : 'Waiting to start';
    state.teams.forEach((team, index) => {
      get('name-' + index).textContent = team.name;
      get('score-' + index).textContent = team.points;
    });
    renderClock(state.time);
  }

  function renderNextRound(deadline) {
    const label = get('next-round-status');
    label.hidden = deadline === undefined;
    if (deadline === undefined) return;
    const seconds = Math.ceil(timeLeft(deadline) / 1000);
    label.textContent = seconds ? 'Next round in ' + seconds + 's' : 'Starting next round…';
  }

  function startHost() {
    get('host').hidden = false;
    const language = get('language');
    const duration = get('duration');
    const start = get('start');
    const stop = get('stop');
    const restart = get('restart');
    const autoStart = get('auto-start');
    const displayScoring = get('display-scoring');
    const state = {
      round: 0, attempt: 0, status: '', phase: 'ready',
      teams: gameNightScores.read(gameId).slice(0, teamIndexes.length)
    };
    let deadline;
    let nextAt;
    let remaining = null;
    let room;
    let revision = 0;
    let deck = [];
    let previous;
    let roundLanguage;
    const prompt = get('prompt');
    const reveal = get('reveal');

    function showPrompt(visible) {
      prompt.hidden = !visible;
      reveal.textContent = visible ? 'Hide private prompt' : 'Reveal private prompt';
      reveal.setAttribute('aria-expanded', String(visible));
    }

    reveal?.addEventListener('click', () => {
      if (state.phase === 'running') showPrompt(prompt.hidden);
    });

    function snapshot() {
      return {...state, type: prefix + '-state', revision: ++revision,
        displayScoring: displayScoring.checked,
        nextIn: nextAt === undefined ? null : timeLeft(nextAt),
        time: state.phase === 'running' ? timeLeft(deadline) : remaining};
    }

    function refresh() {
      const view = snapshot();
      renderRound(view);
      renderNextRound(nextAt);
      room?.send(view);
      const running = state.phase === 'running';
      language.disabled = duration.disabled = start.disabled = running;
      stop.disabled = !running && nextAt === undefined;
      restart.disabled = state.round === 0;
      if (reveal) reveal.disabled = !running;
      teamIndexes.forEach(index => { get('award-' + index).disabled = !running; });
    }

    function finish(phase, status) {
      remaining = timeLeft(deadline);
      state.phase = phase;
      nextAt = phase === 'expired' && autoStart.checked ? performance.now() + autoDelay : undefined;
      if (privatePrompt) {
        showPrompt(false);
        prompt.textContent = '';
      }
      state.status = status;
      timerChime.observe(state.round, false, phase === 'expired');
      refresh();
    }

    function tick() {
      if (state.phase === 'running') {
        const time = timeLeft(deadline);
        if (time === 0) finish('expired', 'Time’s up');
        else renderClock(time);
      } else if (nextAt !== undefined && timeLeft(nextAt) === 0) {
        nextAt = undefined;
        if (duration.validity.valid) beginRound();
        else refresh();
      }
      renderNextRound(nextAt);
    }

    start.addEventListener('click', () => {
      if (state.phase === 'running' || !duration.reportValidity()) return;
      void timerChime.enable();
      beginRound();
    });

    stop.addEventListener('click', () => {
      if (state.phase === 'running' || nextAt !== undefined) finish('stopped', 'Round stopped');
    });

    restart.addEventListener('click', () => {
      if (!state.round || !duration.reportValidity()) return;
      void timerChime.enable();
      beginRound(true);
    });

    function beginRound(restartRound = false) {
      nextAt = undefined;
      if (!restartRound) {
        if (!deck.length) deck = prompts.map((_, index) => index);
        const options = deck.filter(index => index !== previous);
        previous = options[Math.floor(Math.random() * options.length)];
        deck = deck.filter(index => index !== previous);
        roundLanguage = language.value;
        state.round += 1;
      }
      const selectedPrompt = prompts[previous][roundLanguage === 'ar' ? 1 : 0];
      if (privatePrompt) {
        prompt.lang = roundLanguage;
        prompt.textContent = selectedPrompt;
        showPrompt(false);
      } else {
        state.language = roundLanguage;
        state.clue = selectedPrompt;
      }
      state.attempt += 1;
      state.phase = 'running';
      state.status = privatePrompt ? 'Guess before time runs out' : 'Find it!';
      deadline = performance.now() + duration.valueAsNumber * 1000;
      timerChime.observe(state.round, true, false);
      refresh();
    }

    autoStart.addEventListener('change', () => {
      nextAt = autoStart.checked && state.phase === 'expired'
        ? performance.now() + autoDelay : undefined;
      refresh();
    });
    displayScoring.addEventListener('change', refresh);

    function awardPoint(index) {
      if (state.phase !== 'running') return;
      tick();
      if (state.phase !== 'running') return;
      const team = state.teams[index];
      team.points = gameNightScores.addPoints(index, 1, gameId);
      beginRound();
    }

    teamIndexes.forEach(index => {
      const input = get('team-' + index);
      const award = get('award-' + index);
      input.addEventListener('input', () => {
        gameNightScores.rename(index, input.value);
        state.teams[index].name = input.value.trim() || defaultTeam(index);
        award.textContent = state.teams[index].name + ' ' + action;
        refresh();
      });
      award.addEventListener('click', () => {
        awardPoint(index);
      });
    });

    function syncTeams(saved) {
      state.teams = saved.slice(0, teamIndexes.length);
      state.teams.forEach((team, index) => {
        get('team-' + index).value = team.name;
        get('award-' + index).textContent = team.name + ' ' + action;
      });
      refresh();
    }
    syncTeams(gameNightScores.read(gameId));
    gameNightScores.subscribe(syncTeams, gameId);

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
      room = openDisplayRoom(gameId, id, key, true, (message, route) => {
        if (message?.type === prefix + '-award') {
          if (displayScoring.checked && state.round === message.round && state.attempt === message.attempt &&
              teamIndexes.includes(message.team)) {
            awardPoint(message.team);
          }
          return;
        }
        if (message?.type !== prefix + '-ready') return;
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
    let nextAt;
    let round;
    let attempt;
    const scoreButtons = teamIndexes.map(index => get('display-award-' + index));
    let lastSeen = -Infinity;
    let online = false;
    function status() {
      if (performance.now() - lastSeen < 12000) return;
      get('score-hint').hidden = true;
      scoreButtons.forEach(button => { button.disabled = true; });
      roomStatus(online ? 'Waiting for the host…' : 'Connecting to the room…');
    }
    const room = openDisplayRoom(gameId, ...parts, false, state => {
      if (state?.type !== prefix + '-state' || state.revision <= revision) return;
      revision = state.revision;
      lastSeen = performance.now();
      roomStatus('Live display');
      timerChime.observe(state.round, state.phase === 'running' && state.time > 0, state.phase === 'expired');
      deadline = state.phase === 'running' ? performance.now() + state.time : undefined;
      nextAt = Number.isFinite(state.nextIn) ? performance.now() + state.nextIn : undefined;
      round = state.round;
      attempt = state.attempt;
      const canScore = state.phase === 'running' && state.displayScoring === true;
      get('score-hint').hidden = !canScore;
      scoreButtons.forEach((button, index) => {
        button.disabled = !canScore;
        button.setAttribute('aria-label', canScore
          ? 'Award one point to ' + state.teams[index].name : state.teams[index].name + ', score ' + state.teams[index].points);
      });
      renderRound(state);
      renderNextRound(nextAt);
    }, ready => { online = ready; status(); });
    scoreButtons.forEach((button, team) => {
      button.addEventListener('click', () => {
        if (!button.disabled) room.send({type: prefix + '-award', round, attempt, team});
      });
    });
    function announce() {
      room.send({type: prefix + '-ready'});
      status();
    }
    announce();
    setInterval(announce, 3000);
    setInterval(() => {
      if (deadline !== undefined) renderClock(timeLeft(deadline));
      renderNextRound(nextAt);
    }, 100);
  }

  if (location.hash) startDisplay();
  else startHost();
}
