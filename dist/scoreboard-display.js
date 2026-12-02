'use strict';

const scores = document.getElementById('display-scores');
const status = document.getElementById('display-status');
const summarySection = document.getElementById('score-summary');
const winner = document.getElementById('overall-winner');
const combinedPoints = document.getElementById('combined-points');

function showStatus(message) {
  status.hidden = !message;
  if (status.textContent !== message) status.textContent = message;
}

function render(teams) {
  const summary = gameNightScores.summarize(teams);
  summarySection.hidden = false;
  if (winner.textContent !== summary.label) winner.textContent = summary.label;
  combinedPoints.textContent = summary.total;
  const cards = teams.map(team => {
    const card = document.createElement('section');
    card.className = summary.leaders.length === 1 && summary.leaders[0] === team ? 'score-card is-winner' : 'score-card';
    const list = document.createElement('dl');
    const name = document.createElement('dt');
    const points = document.createElement('dd');
    name.dir = 'auto';
    name.textContent = team.name;
    points.textContent = team.points;
    list.append(name, points);
    card.append(list);
    return card;
  });
  scores.replaceChildren(...cards);
}

function joinRoom() {
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !displayRoomId.test(part))) {
    showStatus('Open the score display link from the Scoreboard.');
    return;
  }
  let lastSeen = -Infinity;
  let revision = 0;
  let online = false;
  function connectionStatus() {
    if (performance.now() - lastSeen < 12000) return;
    showStatus(online ? 'Waiting for the Scoreboard host…' : 'Connecting to the Scoreboard…');
  }
  const room = openDisplayRoom('scoreboard', ...parts, false, message => {
    if (message?.type !== 'scoreboard-state' || message.revision <= revision) return;
    revision = message.revision;
    lastSeen = performance.now();
    showStatus('');
    render(message.teams);
  }, ready => {
    online = ready;
    connectionStatus();
  });
  function announce() {
    room.send({type: 'scoreboard-ready'});
    connectionStatus();
  }
  announce();
  setInterval(announce, 3000);
}

if (location.hash) joinRoom();
else {
  render(gameNightScores.read());
  gameNightScores.subscribe(render);
}
