'use strict';

const timerChime = (() => {
  let audio;
  let enabled = false;
  let armedRound;

  async function enable() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      audio ??= new Audio();
      await audio.resume();
      enabled = audio.state === 'running';
    } catch {
      enabled = false;
    }
    return enabled;
  }

  function play() {
    const start = audio.currentTime;
    [660, 880, 1100].forEach((frequency, index) => {
      const at = start + index * .22;
      const note = audio.createOscillator();
      const gain = audio.createGain();
      note.type = 'sine';
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.55, at + .025);
      gain.gain.exponentialRampToValueAtTime(.001, at + .21);
      note.connect(gain);
      gain.connect(audio.destination);
      note.onended = () => { note.disconnect(); gain.disconnect(); };
      note.start(at);
      note.stop(at + .22);
    });
  }

  function observe(round, running, expired) {
    if (running) {
      armedRound = round;
      return;
    }
    const shouldPlay = expired && armedRound === round && enabled && audio?.state === 'running';
    armedRound = undefined;
    if (shouldPlay) play();
  }

  function bind(button) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      if (enabled) enabled = false;
      else await enable();
      button.setAttribute('aria-pressed', String(enabled));
      button.textContent = enabled ? 'Mute sound' : 'Enable sound';
      button.disabled = false;
    });
  }

  return {enable, observe, bind};
})();
