'use strict';

const totals = document.getElementById('totals');
const addTeam = document.getElementById('add-team');
const rows = [];

function makeRow(index) {
  const card = document.createElement('div');
  card.className = 'team';
  const input = document.createElement('input');
  input.maxLength = 24;
  input.dir = 'auto';
  input.setAttribute('aria-label', 'Team ' + (index + 1) + ' name');
  input.addEventListener('input', () => gameNightScores.rename(index, input.value));
  input.addEventListener('blur', () => { input.value = gameNightScores.read()[index].name; });
  const points = document.createElement('strong');
  const minus = document.createElement('button');
  minus.type = 'button';
  minus.className = 'secondary';
  minus.textContent = '−';
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.textContent = '+';
  minus.addEventListener('click', () => updatePoints(-1));
  plus.addEventListener('click', () => updatePoints(1));

  function updatePoints(delta) {
    gameNightScores.addPoints(index, delta);
    render(gameNightScores.read());
  }

  card.append(input, minus, points, plus);
  totals.append(card);
  const row = {input, minus, points, plus};
  rows.push(row);
  return row;
}

function render(teams) {
  teams.forEach((team, index) => {
    const row = rows[index] ?? makeRow(index);
    if (document.activeElement !== row.input) row.input.value = team.name;
    row.points.textContent = team.points;
    row.minus.disabled = team.points === 0;
    row.minus.setAttribute('aria-label', 'Subtract one point from ' + team.name);
    row.plus.setAttribute('aria-label', 'Add one point to ' + team.name);
  });
  addTeam.disabled = teams.length >= 4;
}

addTeam.addEventListener('click', () => {
  gameNightScores.addTeam();
  render(gameNightScores.read());
  rows.at(-1).input.focus();
});
gameNightScores.subscribe(render);
render(gameNightScores.read());
