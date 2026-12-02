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

  function play(frequencies, spacing, length, volume) {
    const start = audio.currentTime;
    frequencies.forEach((frequency, index) => {
      const at = start + index * spacing;
      const note = audio.createOscillator();
      const gain = audio.createGain();
      note.type = 'sine';
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume, at + .025);
      gain.gain.exponentialRampToValueAtTime(.001, at + length - .01);
      note.connect(gain);
      gain.connect(audio.destination);
      note.onended = () => { note.disconnect(); gain.disconnect(); };
      note.start(at);
      note.stop(at + length);
    });
  }

  function observe(round, running, expired) {
    if (running) {
      armedRound = round;
      return;
    }
    const shouldPlay = expired && armedRound === round && enabled && audio?.state === 'running';
    armedRound = undefined;
    if (shouldPlay) play([660, 880, 1100], .22, .22, .55);
  }

  function celebrate() {
    if (enabled && audio?.state === 'running') play([523.25, 659.25, 783.99, 1046.5, 1318.51], .17, .28, .45);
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

  return {enable, observe, bind, celebrate};
})();
