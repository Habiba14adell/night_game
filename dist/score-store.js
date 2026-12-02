'use strict';

const gameNightScores = (() => {
  const prefix = 'night-game:scores:';
  const pointsPrefix = prefix + 'point:';
  const gamePointsPrefix = prefix + 'game-point:';
  const resetKey = prefix + 'reset-at';
  const finishKey = prefix + 'finish';
  const games = [
    {id: 'stop-its-complete', name: 'Stop! It’s Complete'},
    {id: 'quick-cups', name: 'Quick Cups Stack'},
    {id: 'find-it-fast', name: 'Find It Fast'},
    {id: 'act-it-out', name: 'Act It Out'},
    {id: 'ground-games', name: 'Ground Games'}
  ];
  const memory = new Map();
  let storage;
  try {
    storage = window.localStorage;
    storage.getItem(prefix + 'count');
  } catch {
    storage = undefined;
  }

  function get(key) {
    return memory.has(key) ? memory.get(key) : storage?.getItem(key);
  }

  function set(key, value) {
    const text = String(value);
    try {
      if (storage) {
        storage.setItem(key, text);
        memory.delete(key);
        return;
      }
    } catch {
      // A restricted browser can still keep scores for this page.
    }
    memory.set(key, text);
  }

  function read(scope = 'overall') {
    const count = Math.max(2, Math.min(4, Number(get(prefix + 'count')) || 2));
    const teams = Array.from({length: count}, (_, index) => ({
      name: get(prefix + 'name:' + index) || 'Team ' + (index + 1), points: 0
    }));
    const events = [];
    const resetAt = Number(get(resetKey)) || 0;
    const keys = new Set(memory.keys());
    for (let index = 0; storage && index < storage.length; index += 1) keys.add(storage.key(index));
    for (const key of keys) {
      if (!key) continue;
      const isGame = key.startsWith(gamePointsPrefix);
      if (!isGame && !key.startsWith(pointsPrefix)) continue;
      const fields = key.slice(isGame ? gamePointsPrefix.length : pointsPrefix.length).split(':');
      const game = isGame ? fields.shift() : 'manual';
      if (scope !== 'overall' && scope !== game) continue;
      const [index, time, id] = fields;
      const points = Number(get(key));
      if (id && teams[index] && Number(time) > resetAt && Number.isFinite(Number(time)) && Number.isSafeInteger(points)) {
        events.push({game, index, time: Number(time), id, points});
      }
    }
    events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    const subtotals = new Map();
    for (const event of events) {
      const key = event.game + ':' + event.index;
      const points = (subtotals.get(key) || 0) + event.points;
      subtotals.set(key, event.game === 'manual' ? points : Math.max(0, points));
    }
    teams.forEach((team, index) => {
      if (scope !== 'overall') team.points = subtotals.get(scope + ':' + index) || 0;
      else {
        const manual = subtotals.get('manual:' + index) || 0;
        const gameTotal = games.reduce((total, game) => total + (subtotals.get(game.id + ':' + index) || 0), 0);
        team.points = Math.max(0, manual + gameTotal);
      }
    });
    return teams;
  }

  function rename(index, name) {
    set(prefix + 'name:' + index, name.trim().slice(0, 24));
    clearFinish();
  }

  function addTeam() {
    const count = read().length;
    if (count < 4) {
      set(prefix + 'count', count + 1);
      clearFinish();
    }
  }

  function addPoints(index, points, scope = 'manual') {
    // Each change has its own key so simultaneous awards do not overwrite one another.
    const time = performance.timeOrigin + performance.now();
    const id = crypto.randomUUID();
    const eventPrefix = scope === 'manual' ? pointsPrefix : gamePointsPrefix + scope + ':';
    set(eventPrefix + index + ':' + time + ':' + id, points);
    clearFinish();
    return read(scope === 'manual' ? 'overall' : scope)[index].points;
  }

  function reset() {
    set(resetKey, performance.timeOrigin + performance.now());
    clearFinish();
  }

  function clearFinish() {
    if (get(finishKey)) set(finishKey, '');
  }

  function finishRace(teams) {
    set(finishKey, JSON.stringify({id: crypto.randomUUID(), teams}));
  }

  function finishedRace(teams) {
    try {
      const result = JSON.parse(get(finishKey) || 'null');
      return result && JSON.stringify(result.teams) === JSON.stringify(teams) ? result.id : null;
    } catch {
      return null;
    }
  }

  function subscribe(callback, scope) {
    window.addEventListener('storage', event => {
      if (event.key === null || event.key.startsWith(prefix)) callback(read(scope));
    });
  }

  function summarize(teams) {
    const total = teams.reduce((sum, team) => sum + team.points, 0);
    const highest = Math.max(0, ...teams.map(team => team.points));
    const leaders = highest ? teams.filter(team => team.points === highest) : [];
    const label = leaders.length === 0 ? 'No points yet' : leaders.length === 1
      ? 'Winning team: ' + leaders[0].name + ' (' + highest + ')'
      : 'Tied for first: ' + leaders.map(team => team.name).join(', ') + ' (' + highest + ' each)';
    return {total, leaders, label};
  }

  return {read, rename, addTeam, addPoints, subscribe, reset, games, summarize, finishRace, finishedRace};
})();
