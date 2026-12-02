'use strict';

const raceAudio = (() => {
  let context;
  let enabled = false;
  let winnerBuffer;
  let drums;
  let beatTimer;
  let winnerSource;
  let generation = 0;

  function audible() {
    return enabled && context?.state === 'running';
  }

  function stop() {
    generation += 1;
    clearInterval(beatTimer);
    beatTimer = undefined;
    if (drums) {
      drums.disconnect();
      drums = undefined;
    }
    if (winnerSource) {
      winnerSource.stop();
      winnerSource = undefined;
    }
  }

  function loadWinner() {
    winnerBuffer ??= fetch('pw23check-winning-218995.mp3')
      .then(response => {
        if (!response.ok) throw new Error('Winner sound unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(() => {
        winnerBuffer = undefined;
        return null;
      });
    return winnerBuffer;
  }

  async function toggle() {
    if (enabled) {
      enabled = false;
      stop();
      return false;
    }
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      context ??= new Audio();
      await context.resume();
      enabled = context.state === 'running';
      if (enabled) void loadWinner();
    } catch {
      enabled = false;
    }
    return enabled;
  }

  function startCounting() {
    stop();
    if (!audible()) return;
    drums = context.createGain();
    drums.gain.value = .55;
    drums.connect(context.destination);
    const noise = context.createBuffer(1, Math.floor(context.sampleRate * .09), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

    function heartbeat(at, pitch, volume) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.setValueAtTime(pitch, at);
      oscillator.frequency.exponentialRampToValueAtTime(33, at + .12);
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + .14);
      oscillator.connect(gain);
      gain.connect(drums);
      oscillator.start(at);
      oscillator.stop(at + .15);
    }

    function drum(at, volume) {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1100;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + .08);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(drums);
      source.start(at);
    }

    function beat() {
      const at = context.currentTime + .01;
      heartbeat(at, 78, .75);
      heartbeat(at + .15, 66, .55);
      drum(at + .28, .30);
      drum(at + .39, .34);
      drum(at + .50, .44);
    }

    beat();
    beatTimer = setInterval(beat, 620);
  }

  async function playWinner() {
    stop();
    if (!audible()) return;
    const atGeneration = generation;
    const buffer = await loadWinner();
    if (!buffer || generation !== atGeneration || !audible()) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = .8;
    source.connect(gain);
    gain.connect(context.destination);
    winnerSource = source;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (winnerSource === source) winnerSource = undefined;
    };
    source.start();
  }

  return {toggle, startCounting, playWinner, stop};
})();
