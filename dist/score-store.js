'use strict';

const gameNightScores = (() => {
  const prefix = 'night-game:scores:';
  const pointsPrefix = prefix + 'point:';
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

  function read() {
    const count = Math.max(2, Math.min(4, Number(get(prefix + 'count')) || 2));
    const teams = Array.from({length: count}, (_, index) => ({
      name: get(prefix + 'name:' + index) || 'Team ' + (index + 1), points: 0
    }));
    const events = [];
    const keys = new Set(memory.keys());
    for (let index = 0; storage && index < storage.length; index += 1) keys.add(storage.key(index));
    for (const key of keys) {
      if (!key?.startsWith(pointsPrefix)) continue;
      const [index, time, id] = key.slice(pointsPrefix.length).split(':');
      const points = Number(get(key));
      if (id && teams[index] && Number.isFinite(Number(time)) && Number.isSafeInteger(points)) {
        events.push({index, time: Number(time), id, points});
      }
    }
    events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    events.forEach(event => {
      const team = teams[event.index];
      team.points = Math.max(0, team.points + event.points);
    });
    return teams;
  }

  function rename(index, name) {
    set(prefix + 'name:' + index, name.trim().slice(0, 24));
  }

  function addTeam() {
    const count = read().length;
    if (count < 4) set(prefix + 'count', count + 1);
  }

  function addPoints(index, points) {
    // Each change has its own key so simultaneous awards do not overwrite one another.
    const time = performance.timeOrigin + performance.now();
    const id = crypto.randomUUID();
    set(pointsPrefix + index + ':' + time + ':' + id, points);
    return read()[index].points;
  }

  function subscribe(callback) {
    window.addEventListener('storage', event => {
      if (event.key === null || event.key.startsWith(prefix)) callback(read());
    });
  }

  return {read, rename, addTeam, addPoints, subscribe};
})();
