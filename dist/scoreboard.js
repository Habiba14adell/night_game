'use strict';

const totals = document.getElementById('totals');
const addTeam = document.getElementById('add-team');
const resetScores = document.getElementById('reset-scores');
const finishRace = document.getElementById('finish-race');
const finishStatus = document.getElementById('finish-status');
let winner = document.getElementById('overall-winner');
let combinedPoints = document.getElementById('combined-points');
const gameHead = document.getElementById('game-score-head');
const gameBody = document.getElementById('game-score-body');
const rows = [];
let room;
let revision = 0;

function snapshot(teams) {
  const finish = gameNightScores.finishedRace?.(teams);
  const visibleTeams = finish ? teams : teams.map(team => ({name: team.name, points: 0}));
  return {type: 'scoreboard-state', revision: ++revision, teams: visibleTeams, finish};
}

function makeRow(index) {
  const card = document.createElement('div');
  card.className = 'team';
  const input = document.createElement('input');
  input.maxLength = 24;
  input.dir = 'auto';
  input.setAttribute('aria-label', 'Team ' + (index + 1) + ' name');
  input.addEventListener('input', () => {
    gameNightScores.rename(index, input.value);
    render(gameNightScores.read());
  });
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
  if (finishRace) finishRace.disabled = teams.every(team => team.points === 0);
  if (finishStatus) {
    finishStatus.hidden = !gameNightScores.finishedRace?.(teams);
    if (!finishStatus.hidden) finishStatus.textContent = 'Race finished. The score display is revealing the result.';
  }
  renderStandings(teams);
  renderBreakdown(teams);
  room?.send(snapshot(teams));
}

function renderStandings(teams) {
  // Cached versions of the page can have the table but lack the summary fields.
  if (!winner) {
    winner = document.createElement('p');
    winner.id = 'overall-winner';
    winner.setAttribute('role', 'status');
    totals.before(winner);
  }
  if (!combinedPoints) {
    const line = document.createElement('p');
    combinedPoints = document.createElement('strong');
    combinedPoints.id = 'combined-points';
    line.append('Combined points ', combinedPoints);
    totals.before(line);
  }
  const summary = gameNightScores.summarize?.(teams) ?? summarizeLegacy(teams);
  combinedPoints.textContent = summary.total;
  if (winner.textContent !== summary.label) winner.textContent = summary.label;
}

function summarizeLegacy(teams) {
  const total = teams.reduce((sum, team) => sum + team.points, 0);
  const highest = Math.max(...teams.map(team => team.points));
  const leaders = teams.filter(team => team.points === highest).map(team => team.name);
  const label = highest === 0 ? 'No points yet' : leaders.length === 1
    ? 'Winning team: ' + leaders[0] + ' (' + highest + ')'
    : 'Tied for first: ' + leaders.join(', ') + ' (' + highest + ' each)';
  return {total, label};
}

function renderBreakdown(teams) {
  if (!gameHead || !gameBody || !gameNightScores.games) return;
  const header = document.createElement('tr');
  header.append(cell('th', 'Game', 'col'));
  teams.forEach(team => header.append(cell('th', team.name, 'col')));
  gameHead.replaceChildren(header);
  const categories = [...gameNightScores.games, {id: 'manual', name: 'Manual adjustments'}];
  const rows = categories.map(category => {
    const row = document.createElement('tr');
    const groundGames = category.id === 'ground-games';
    row.append(cell('th', groundGames ? 'Extra points (Ground Games)' : category.name, 'row'));
    gameNightScores.read(category.id).forEach((team, index) => {
      if (groundGames) row.append(extraPointCell(team, index, category.id));
      else row.append(cell('td', team.points));
    });
    return row;
  });
  gameBody.replaceChildren(...rows);
}

function extraPointCell(team, index, scope) {
  const entry = document.createElement('td');
  const controls = document.createElement('div');
  controls.className = 'ground-points';
  const count = cell('span', team.points);
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'ground-add-' + index;
  button.textContent = '+1';
  button.setAttribute('aria-label', 'Add one extra point to ' + team.name);
  button.addEventListener('click', () => {
    const restoreFocus = document.activeElement === button;
    gameNightScores.addPoints(index, 1, scope);
    render(gameNightScores.read());
    if (restoreFocus) document.getElementById(button.id)?.focus();
  });
  controls.append(count, button);
  entry.append(controls);
  return entry;
}

function cell(tag, text, scope) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (scope) element.scope = scope;
  return element;
}

addTeam.addEventListener('click', () => {
  gameNightScores.addTeam();
  render(gameNightScores.read());
  rows.at(-1).input.focus();
});
resetScores.addEventListener('click', () => {
  if (!window.confirm('Reset all game scores and manual points to zero? Team names will be kept.')) return;
  gameNightScores.reset();
  render(gameNightScores.read());
});
finishRace?.addEventListener('click', () => {
  const teams = gameNightScores.read();
  if (teams.every(team => team.points === 0)) return;
  gameNightScores.finishRace(teams);
  render(teams);
});
gameNightScores.subscribe(render);
render(gameNightScores.read());

const createDisplay = document.getElementById('create-display');
const displayLink = document.getElementById('display-link');
const displayStatus = document.getElementById('display-status');

createDisplay.addEventListener('click', () => {
  const id = crypto.randomUUID();
  const secret = crypto.randomUUID();
  const url = new URL('scoreboard-display.html', location.href);
  url.hash = id + '.' + secret;
  displayLink.value = url.href;
  createDisplay.hidden = true;
  document.getElementById('display-share').hidden = false;
  let lastViewer = -Infinity;
  let online = false;

  function showStatus() {
    const status = performance.now() - lastViewer < 12000 ? 'Display connected'
      : online ? 'Link ready. Keep this Scoreboard tab open.' : 'Connecting the display link…';
    if (displayStatus.textContent !== status) displayStatus.textContent = status;
  }

  room = openDisplayRoom('scoreboard', id, secret, true, (message, route) => {
    if (message?.type !== 'scoreboard-ready') return;
    lastViewer = performance.now();
    room.send(snapshot(gameNightScores.read()), route);
    showStatus();
  }, ready => {
    online = ready;
    showStatus();
  });
  showStatus();
  setInterval(showStatus, 3000);
});

document.getElementById('copy-display').addEventListener('click', async () => {
  const status = document.getElementById('copy-status');
  try {
    await navigator.clipboard.writeText(displayLink.value);
    status.textContent = 'Link copied';
  } catch {
    displayLink.select();
    status.textContent = 'Copy the selected display link.';
  }
});
