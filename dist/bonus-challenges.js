'use strict';

const challenge = document.getElementById('bonus-challenge');
const prompt = document.getElementById('bonus-prompt');
const language = document.getElementById('bonus-language');
const random = document.getElementById('random-bonus');
const label = document.getElementById('choose-bonus-label');
const heading = document.getElementById('bonus-heading');
const englishOptions = [...challenge.options].map(option => option.textContent);

function showPrompt() {
  const option = challenge.selectedOptions[0];
  const text = (language.value === 'ar' ? option.dataset.promptAr : option.dataset.prompt) || '';
  prompt.textContent = text;
  prompt.hidden = !text;
}

function setLanguage() {
  const arabic = language.value === 'ar';
  const direction = arabic ? 'rtl' : 'ltr';
  const selected = challenge.value;
  [...challenge.options].forEach((option, index) => {
    option.textContent = arabic ? option.dataset.ar : englishOptions[index];
  });
  challenge.value = selected;
  for (const element of [challenge, prompt, heading, label, random]) {
    element.lang = language.value;
    element.dir = direction;
  }
  heading.textContent = arabic ? 'تحدّي بونص' : 'Bonus challenge';
  label.textContent = arabic ? 'اختار تحدّي' : 'Choose a challenge';
  random.textContent = arabic ? 'تحدّي عشوائي' : 'Random challenge';
  showPrompt();
}

challenge.addEventListener('change', showPrompt);
language.addEventListener('change', setLanguage);
random.addEventListener('click', () => {
  const choices = [...challenge.options].filter(option => option.value && option.value !== challenge.value);
  challenge.value = choices[Math.floor(Math.random() * choices.length)].value;
  showPrompt();
});
setLanguage();
