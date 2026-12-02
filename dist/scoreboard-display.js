'use strict';

const scores = document.getElementById('display-scores');
const status = document.getElementById('display-status');
const summarySection = document.getElementById('score-summary');
const winner = document.getElementById('overall-winner');
const combinedPoints = document.getElementById('combined-points');
const soundButton = document.getElementById('timer-sound');
if (soundButton) timerChime.bind(soundButton);
let finishedId;
let animationFrame;

function showStatus(message) {
  status.hidden = !message;
  if (status.textContent !== message) status.textContent = message;
}

function render(teams, finish = null) {
  if (finish && finish === finishedId) return;
  finishedId = finish;
  if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
  animationFrame = undefined;
  const summary = gameNightScores.summarize(teams);
  summarySection.hidden = false;
  winner.classList.remove('celebrate');
  const counters = [];
  const cards = teams.map(team => {
    const card = document.createElement('section');
    card.className = 'score-card';
    const list = document.createElement('dl');
    const name = document.createElement('dt');
    const points = document.createElement('dd');
    name.dir = 'auto';
    name.textContent = team.name;
    counters.push(points);
    list.append(name, points);
    card.append(list);
    return card;
  });
  scores.replaceChildren(...cards);

  function showCounts(progress) {
    let total = 0;
    counters.forEach((counter, index) => {
      const points = Math.floor(teams[index].points * progress);
      counter.textContent = points;
      total += points;
    });
    combinedPoints.textContent = total;
  }

  function reveal() {
    showCounts(1);
    winner.textContent = summary.label;
    if (summary.leaders.length === 1) cards[teams.indexOf(summary.leaders[0])].classList.add('is-winner');
    if (finish) {
      winner.classList.add('celebrate');
      if (soundButton) timerChime.celebrate();
    }
  }

  if (!finish || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reveal();
    return;
  }
  winner.textContent = 'Counting the final scores…';
  showCounts(0);
  const started = performance.now();
  function countUp(now) {
    const progress = Math.min(1, (now - started) / 1800);
    if (progress === 1) {
      animationFrame = undefined;
      reveal();
      return;
    }
    showCounts(1 - (1 - progress) ** 2);
    animationFrame = requestAnimationFrame(countUp);
  }
  animationFrame = requestAnimationFrame(countUp);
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
    render(message.teams, message.finish);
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
  const showScores = teams => render(teams, gameNightScores.finishedRace?.(teams));
  showScores(gameNightScores.read());
  gameNightScores.subscribe(showScores);
}
