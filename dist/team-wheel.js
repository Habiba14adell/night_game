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
let draft;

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

function showTeams(teams, sizes) {
  const results = get('team-results');
  results.replaceChildren();
  teams.forEach((names, index) => {
    const card = document.createElement('article');
    card.className = 'result-team';
    const heading = document.createElement('h3');
    heading.textContent = 'Team ' + (index + 1) + ' · ' + names.length + '/' + sizes[index];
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
  draft = undefined;
  const names = playerNames();
  get('player-count').textContent = names.length + (names.length === 1 ? ' player' : ' players');
  if (names.length >= 2) teamCount.max = names.length;
  else teamCount.removeAttribute('max');
  get('results').hidden = true;
  get('wheel-status').textContent = '';
  spinButton.textContent = 'Spin for Team 1';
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

  if (!draft || draft.complete) {
    draft = {
      teams: Array.from({length: count}, () => []),
      sizes: Array.from({length: count}, (_, index) =>
        Math.floor(names.length / count) + Number(index < names.length % count)),
      remaining: names,
      current: 0,
      complete: false
    };
    get('results').hidden = true;
  }
  const {teams, sizes, remaining, current} = draft;
  const lastTeam = teams.length - 1;
  const pick = Math.floor(Math.random() * remaining.length);
  drawWheel(remaining);

  input.disabled = teamCount.disabled = spinButton.disabled = true;
  get('wheel-status').textContent = 'Picking for Team ' + (current + 1) + '…';

  // Bring the selected slice to the pointer at twelve o'clock.
  const target = (270 - (pick + .5) * 360 / remaining.length + 360) % 360;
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
  const [player] = remaining.splice(pick, 1);
  teams[current].push(player);
  let status = player + ' joins Team ' + (current + 1) + '.';
  if (teams[current].length === sizes[current]) draft.current += 1;
  if (draft.current === lastTeam) {
    teams[lastTeam] = remaining.splice(0);
    draft.complete = true;
    status += ' The remaining players make up Team ' + (lastTeam + 1) + '.';
  }
  showTeams(teams, sizes);
  get('wheel-status').textContent = status;
  input.disabled = teamCount.disabled = spinButton.disabled = false;
  spinButton.textContent = draft.complete ? 'Start a new draw' : 'Spin for Team ' + (draft.current + 1);
});

refreshSetup();

