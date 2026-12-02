'use strict';

const container = document.getElementById('extra-teams');
const status = document.getElementById('extra-status');
const rows = [];
const scoreScope = document.body.dataset.scoreScope || 'manual';
const visibleScope = scoreScope === 'manual' ? 'overall' : scoreScope;
const showingGroundRoom = scoreScope === 'ground-games' && Boolean(location.hash);
let onScoresRendered;
let onScoreRequested;

function makeRow(index) {
  const row = document.createElement('div');
  row.className = 'team extra-row';
  const name = document.createElement('span');
  name.dir = 'auto';
  const points = document.createElement('strong');
  const add = document.createElement('button');
  add.type = 'button';
  add.textContent = '+1';
  add.addEventListener('click', () => {
    if (add.disabled) return;
    if (onScoreRequested) {
      onScoreRequested(index);
      return;
    }
    gameNightScores.addPoints(index, 1, scoreScope);
    const teams = gameNightScores.read(visibleScope);
    render(teams);
    status.textContent = teams[index].name + ' gained 1 point.';
  });
  row.append(name, points, add);
  add.hidden = showingGroundRoom;
  container.append(row);
  const entry = {row, name, points, add};
  rows.push(entry);
  return entry;
}

function render(teams) {
  while (rows.length > teams.length) rows.pop().row.remove();
  teams.forEach((team, index) => {
    const row = rows[index] ?? makeRow(index);
    row.name.textContent = team.name;
    row.points.textContent = team.points;
    row.add.setAttribute('aria-label', 'Add one point to ' + team.name);
  });
  onScoresRendered?.(teams);
}

if (!showingGroundRoom) {
  gameNightScores.subscribe(render, visibleScope);
  render(gameNightScores.read(visibleScope));
}
