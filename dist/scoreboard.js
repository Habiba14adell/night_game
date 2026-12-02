'use strict';

const totals = document.getElementById('totals');
const addTeam = document.getElementById('add-team');
const rows = [];
let room;
let revision = 0;

function snapshot(teams) {
  return {type: 'scoreboard-state', revision: ++revision, teams};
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
  room?.send(snapshot(teams));
}

addTeam.addEventListener('click', () => {
  gameNightScores.addTeam();
  render(gameNightScores.read());
  rows.at(-1).input.focus();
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
