'use strict';

const challenge = document.getElementById('bonus-challenge');
const prompt = document.getElementById('bonus-prompt');

function showPrompt() {
  const text = challenge.selectedOptions[0].dataset.prompt || '';
  prompt.textContent = text;
  prompt.hidden = !text;
}

challenge.addEventListener('change', showPrompt);
document.getElementById('random-bonus').addEventListener('click', () => {
  const choices = [...challenge.options].filter(option => option.value && option.value !== challenge.value);
  challenge.value = choices[Math.floor(Math.random() * choices.length)].value;
  showPrompt();
});
showPrompt();
