'use strict';

const get = id => document.getElementById(id);
const stack = get('stack');
const next = get('next-stack');
const teams = ['one', 'two'].map((key, index) => ({
  name: get('team-' + key),
  points: 0,
  score: get('score-' + key),
  award: get('award-' + key),
  fallback: 'Team ' + (index + 1)
}));
let previousPattern;
let round = 0;
let inPlay = false;

// Every arrangement uses exactly three cups of each color.
const patterns = Array.from({length: 64}, (_, index) => index.toString(2).padStart(6, '0'))
  .filter(pattern => pattern.replaceAll('0', '').length === 3);

function drawStack() {
  const choices = patterns.filter(pattern => pattern !== previousPattern);
  const pattern = choices[Math.floor(Math.random() * choices.length)];
  previousPattern = pattern;
  stack.replaceChildren();
  for (let level = 1, index = 0; level <= 3; level += 1) {
    const row = document.createElement('div');
    row.className = 'cup-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', ['Top row', 'Middle row', 'Bottom row'][level - 1]);
    for (let position = 0; position < level; position += 1, index += 1) {
      const red = pattern[index] === '0';
      const cup = document.createElement('span');
      cup.className = red ? 'cup cup-red' : 'cup cup-blue';
      cup.setAttribute('role', 'img');
      cup.setAttribute('aria-label', red ? 'Red cup' : 'Blue cup');
      cup.textContent = red ? 'R' : 'B';
      row.append(cup);
    }
    stack.append(row);
  }
  stack.hidden = false;
}

function nameOf(team) {
  return team.name.value.trim() || team.fallback;
}

function updateTeamName(team) {
  team.award.textContent = nameOf(team) + ' finished first';
  team.score.setAttribute('aria-label', nameOf(team) + ' score');
}

function refreshControls() {
  next.disabled = inPlay;
  teams.forEach(team => { team.award.disabled = !inPlay; });
}

teams.forEach(team => {
  team.name.addEventListener('input', () => updateTeamName(team));
  team.name.addEventListener('blur', () => { team.name.value = nameOf(team); });
  team.award.addEventListener('click', () => {
    if (!inPlay) return;
    inPlay = false;
    team.score.value = ++team.points;
    get('round-status').textContent = nameOf(team) + ' wins round ' + round + ' and gets 1 point.';
    next.hidden = false;
    refreshControls();
    next.focus();
  });
});

next.addEventListener('click', () => {
  if (inPlay) return;
  inPlay = true;
  get('stack-heading').textContent = 'Round ' + ++round;
  get('stack-guide').textContent = 'Copy this stack with your cups.';
  drawStack();
  next.hidden = true;
  next.textContent = 'Next round';
  get('round-status').textContent = 'Award the point to the first team to match the stack.';
  refreshControls();
  teams[0].award.focus();
});
