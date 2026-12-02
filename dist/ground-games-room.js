'use strict';

const roomStatus = document.getElementById('ground-room-status');
const groundRoom = document.getElementById('ground-room');
const share = document.getElementById('ground-share');
const link = document.getElementById('ground-link');
const open = document.getElementById('open-ground-display');

function setGroundStatus(message) {
  if (roomStatus.textContent !== message) roomStatus.textContent = message;
}

function createGroundRoom() {
  if (!window.crypto?.randomUUID || !crypto.subtle) {
    setGroundStatus('Open the site over HTTPS to create a room.');
    return;
  }
  const id = crypto.randomUUID();
  const secret = crypto.randomUUID();
  const url = new URL(location.href);
  url.hash = id + '.' + secret;
  link.value = url.href;
  open.href = url.href;
  share.hidden = false;
  document.getElementById('create-ground-room').hidden = true;
  let revision = 0;
  let lastViewer = -Infinity;
  let online = false;

  function updateStatus() {
    if (performance.now() - lastViewer < 12000) setGroundStatus('Display connected');
    else setGroundStatus(online ? 'Room ready. Open the display link.' : 'Connecting the display…');
  }

  function sendScores(teams, route) {
    room.send({type: 'ground-scores', revision: ++revision, teams}, route);
  }

  const room = openDisplayRoom('ground-games', id, secret, true, (message, route) => {
    if (message?.type !== 'ground-ready') return;
    lastViewer = performance.now();
    sendScores(gameNightScores.read('ground-games'), route);
    updateStatus();
  }, ready => {
    online = ready;
    updateStatus();
  });

  onScoresRendered = sendScores;
  updateStatus();
  setInterval(updateStatus, 3000);
}

function joinGroundRoom() {
  document.body.classList.add('ground-display');
  document.getElementById('ground-guide').hidden = true;
  const parts = location.hash.slice(1).split('.');
  if (parts.length !== 2 || parts.some(part => !displayRoomId.test(part))) {
    setGroundStatus('Open the display link from the Ground Games host.');
    return;
  }
  let lastSeen = -Infinity;
  let revision = 0;
  let online = false;
  function updateStatus() {
    if (performance.now() - lastSeen < 12000) return;
    setGroundStatus(online ? 'Waiting for the host…' : 'Connecting to the room…');
  }
  const room = openDisplayRoom('ground-games', ...parts, false, message => {
    if (message?.type !== 'ground-scores' || message.revision <= revision) return;
    revision = message.revision;
    lastSeen = performance.now();
    render(message.teams);
    setGroundStatus('Live display');
  }, ready => {
    online = ready;
    updateStatus();
  });

  function announce() {
    room.send({type: 'ground-ready'});
    updateStatus();
  }
  announce();
  setInterval(announce, 3000);
}

if (showingGroundRoom) joinGroundRoom();
else {
  groundRoom.hidden = false;
  document.getElementById('create-ground-room').addEventListener('click', createGroundRoom);
  document.getElementById('copy-ground-link').addEventListener('click', async () => {
    const copyStatus = document.getElementById('ground-copy-status');
    try {
      await navigator.clipboard.writeText(link.value);
      copyStatus.textContent = 'Link copied';
    } catch {
      link.select();
      copyStatus.textContent = 'Copy the selected display link.';
    }
  });
}
