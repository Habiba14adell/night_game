'use strict';

const challenge = document.getElementById('bonus-challenge');
const prompt = document.getElementById('bonus-prompt');
const arabicButton = document.getElementById('bonus-language-ar');
const englishButton = document.getElementById('bonus-language-en');
const random = document.getElementById('random-bonus');
const englishOptions = [...challenge.options].map(option => option.textContent);
let language = 'ar';

function showPrompt() {
  const option = challenge.selectedOptions[0];
  const text = (language === 'ar' ? option.dataset.promptAr : option.dataset.prompt) || '';
  challenge.lang = option.lang;
  challenge.dir = option.dir;
  prompt.textContent = text;
  prompt.hidden = !text;
}

function setLanguage(value) {
  language = value;
  const arabic = language === 'ar';
  const selected = challenge.value;
  [...challenge.options].forEach((option, index) => {
    const translated = arabic && option.dataset.ar;
    option.textContent = translated || englishOptions[index];
    option.lang = translated ? 'ar' : 'en';
    option.dir = translated ? 'rtl' : 'ltr';
  });
  challenge.value = selected;
  prompt.lang = language;
  prompt.dir = arabic ? 'rtl' : 'ltr';
  arabicButton.setAttribute('aria-pressed', String(arabic));
  englishButton.setAttribute('aria-pressed', String(!arabic));
  showPrompt();
}

challenge.addEventListener('change', showPrompt);
arabicButton.addEventListener('click', () => setLanguage('ar'));
englishButton.addEventListener('click', () => setLanguage('en'));
random.addEventListener('click', () => {
  const choices = [...challenge.options].filter(option => option.value && option.value !== challenge.value);
  challenge.value = choices[Math.floor(Math.random() * choices.length)].value;
  showPrompt();
});
setLanguage(language);
