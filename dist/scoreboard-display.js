'use strict';

const scores = document.getElementById('display-scores');
const status = document.getElementById('display-status');
const summarySection = document.getElementById('score-summary');
const winner = document.getElementById('overall-winner');
const combinedPoints = document.getElementById('combined-points');
const soundButton = document.getElementById('timer-sound');
const calculate = document.getElementById('calculate-winner');
const confetti = document.getElementById('confetti');
if (soundButton) timerChime.bind(soundButton);
let soundChosen = false;
soundButton?.addEventListener('click', () => { soundChosen = true; });
let finishedId;
let latestTeams;
let latestSignature;
let animationFrame;
let playbackId = 0;

function showStatus(message) {
  status.hidden = !message;
  if (status.textContent !== message) status.textContent = message;
}

function render(teams, finish = null) {
  const signature = JSON.stringify(teams);
  if (signature === latestSignature && finish === finishedId) return;
  latestSignature = signature;
  latestTeams = teams;
  finishedId = finish;
  showScores(teams, Boolean(finish));
}

function showScores(teams, celebrate, soundReady) {
  const playback = ++playbackId;
  if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
  animationFrame = undefined;
  const summary = gameNightScores.summarize(teams);
  summarySection.hidden = false;
  winner.classList.remove('celebrate');
  confetti?.replaceChildren();
  if (calculate) calculate.disabled = true;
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

  function showCounts(count) {
    let total = 0;
    counters.forEach((counter, index) => {
      const points = Math.min(teams[index].points, count);
      counter.textContent = points;
      total += points;
    });
    combinedPoints.textContent = total;
  }

  function reveal() {
    showCounts(celebrate ? Infinity : 0);
    winner.textContent = celebrate ? summary.label : 'Waiting for the race to finish';
    if (celebrate && summary.leaders.length === 1) {
      cards[teams.indexOf(summary.leaders[0])].classList.add('is-winner');
    }
    if (calculate) calculate.disabled = !celebrate || summary.total === 0;
    if (celebrate && summary.total > 0) {
      winner.classList.add('celebrate');
      if (soundButton) {
        Promise.resolve(soundReady).then(() => {
          if (playback === playbackId) timerChime.celebrate();
        });
      }
      if (!reducedMotion) showConfetti();
    }
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const highest = Math.max(0, ...teams.map(team => team.points));
  if (!celebrate || !highest || reducedMotion) {
    reveal();
    return;
  }
  winner.textContent = 'Counting the final scores…';
  let count = 1;
  showCounts(count);
  const interval = Math.max(24, Math.min(190, 2100 / highest));
  let lastStep = performance.now();
  function countUp(now) {
    if (now - lastStep >= interval) {
      if (count >= highest) {
        animationFrame = undefined;
        reveal();
        return;
      }
      lastStep = now;
      showCounts(++count);
    }
    animationFrame = requestAnimationFrame(countUp);
  }
  animationFrame = requestAnimationFrame(countUp);
}

function showConfetti() {
  if (!confetti) return;
  const colors = ['#dcfb70', '#ffb6d5', '#aa8ced', '#65cfbd', '#f8b77d'];
  const pieces = Array.from({length: 22}, (_, index) => {
    const piece = document.createElement('span');
    piece.style.setProperty('--x', (index * 4.5 + 1) + '%');
    piece.style.setProperty('--color', colors[index % colors.length]);
    piece.style.setProperty('--delay', (index % 5) * 60 + 'ms');
    piece.style.setProperty('--drift', (index % 2 ? 1 : -1) * (18 + index % 7 * 9) + 'px');
    return piece;
  });
  confetti.replaceChildren(...pieces);
}

calculate?.addEventListener('click', () => {
  if (!latestTeams || !finishedId || calculate.disabled) return;
  let soundReady;
  if (soundButton && !soundChosen) {
    soundReady = timerChime.enable().then(enabled => {
      soundButton.setAttribute('aria-pressed', String(enabled));
      soundButton.textContent = enabled ? 'Mute sound' : 'Enable sound';
    });
  }
  showScores(latestTeams, true, soundReady);
});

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
