'use strict';

const get = id => document.getElementById(id);
const input = get('players');
const teamCount = get('team-count');
const spinButton = get('spin');
const wheel = get('wheel');
const context = wheel.getContext('2d');
const colors = ['#473258', '#7863a1', '#354955', '#7a4674', '#46542c', '#565380', '#8a5369', '#2e6a65'];
const turn = Math.PI * 2;
let rotation = 0;

function playerNames() {
  return input.value.split(/\r?\n/u).map(name => name.trim()).filter(Boolean);
}

function drawWheel(names) {
  if (!context) return;
  const count = names.length || colors.length;
  const slice = turn / count;
  const center = wheel.width / 2;
  const radius = center - 6;
  context.clearRect(0, 0, wheel.width, wheel.height);
  for (let index = 0; index < count; index += 1) {
    const angle = index * slice;
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, radius, angle, angle + slice);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    if (count <= 60) {
      context.lineWidth = 2;
      context.strokeStyle = '#211f2b';
      context.stroke();
    }
    if (!names.length || count > 32) continue;
    context.save();
    context.translate(center, center);
    const labelAngle = angle + slice / 2;
    const flip = Math.cos(labelAngle) < 0;
    context.rotate(labelAngle + (flip ? Math.PI : 0));
    context.fillStyle = '#fff7ff';
    context.font = '700 ' + Math.min(30, Math.max(18, 310 / count)) + 'px system-ui';
    context.textBaseline = 'middle';
    context.textAlign = flip ? 'left' : 'right';
    context.fillText(names[index], (flip ? -1 : 1) * radius * .88, 0, radius * .64);
    context.restore();
  }
}

function shuffledIndices(count) {
  const indices = Array.from({length: count}, (_, index) => index);
  for (let end = indices.length - 1; end > 0; end -= 1) {
    const picked = Math.floor(Math.random() * (end + 1));
    [indices[end], indices[picked]] = [indices[picked], indices[end]];
  }
  return indices;
}

function showTeams(teams) {
  const results = get('team-results');
  results.replaceChildren();
  teams.forEach((names, index) => {
    const card = document.createElement('article');
    card.className = 'result-team';
    const heading = document.createElement('h3');
    heading.textContent = 'Team ' + (index + 1);
    const list = document.createElement('ul');
    names.forEach(name => {
      const item = document.createElement('li');
      item.dir = 'auto';
      item.textContent = name;
      list.append(item);
    });
    card.append(heading, list);
    results.append(card);
  });
  get('results').hidden = false;
}

function clearError() {
  get('wheel-error').hidden = true;
  input.removeAttribute('aria-invalid');
  teamCount.removeAttribute('aria-invalid');
}

function showError(field, message) {
  const error = get('wheel-error');
  error.textContent = message;
  error.hidden = false;
  field.setAttribute('aria-invalid', 'true');
  field.focus();
}

function refreshSetup() {
  const names = playerNames();
  get('player-count').textContent = names.length + (names.length === 1 ? ' player' : ' players');
  if (names.length >= 2) teamCount.max = names.length;
  else teamCount.removeAttribute('max');
  get('results').hidden = true;
  get('wheel-status').textContent = '';
  spinButton.textContent = 'Spin and split teams';
  clearError();
  drawWheel(names);
}

input.addEventListener('input', refreshSetup);
teamCount.addEventListener('input', refreshSetup);
get('wheel-setup').addEventListener('submit', async event => {
  event.preventDefault();
  if (spinButton.disabled) return;
  clearError();
  const names = playerNames();
  const count = teamCount.valueAsNumber;
  if (names.length < 2) {
    showError(input, 'Enter at least two player names.');
    return;
  }
  if (!Number.isInteger(count) || count < 2 || count > names.length) {
    showError(teamCount, 'Choose between 2 and ' + names.length + ' teams.');
    return;
  }

  const order = shuffledIndices(names.length);
  const teams = Array.from({length: count}, () => []);
  order.forEach((player, index) => teams[index % count].push(names[player]));

  input.disabled = teamCount.disabled = spinButton.disabled = true;
  get('results').hidden = true;
  get('wheel-status').textContent = 'Spinning…';

  // Bring the center of the first pick's slice to the pointer at twelve o'clock.
  const target = (270 - (order[0] + .5) * 360 / names.length + 360) % 360;
  const distance = (target - rotation + 360) % 360;
  const end = rotation + 360 * 4 + distance;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && wheel.animate) {
    const animation = wheel.animate(
      [{transform: 'rotate(' + rotation + 'deg)'}, {transform: 'rotate(' + end + 'deg)'}],
      {duration: 2000, easing: 'cubic-bezier(.15,.75,.2,1)'}
    );
    await animation.finished.catch(() => {});
  }
  rotation = target;
  wheel.style.transform = 'rotate(' + rotation + 'deg)';
  showTeams(teams);
  get('wheel-status').textContent = names.length + ' players split into ' + teams.length + ' teams.';
  input.disabled = teamCount.disabled = spinButton.disabled = false;
  spinButton.textContent = 'Spin again';
});

refreshSetup();

