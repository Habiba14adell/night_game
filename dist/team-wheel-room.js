'use strict';

const wheelRoomId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function openWheelRoom(id, secret, host, onMessage, onStatus) {
  const local = window.BroadcastChannel ? new BroadcastChannel('team-wheel-' + id + '.' + secret) : null;
  if (local) local.onmessage = ({data}) => onMessage(data, 'local');
  const relay = openRoomRelay(id, secret, host, data => onMessage(data, 'relay'), onStatus);
  return {
    send(message, route) {
      if (route !== 'relay') local?.postMessage(message);
      if (route !== 'local') relay?.send(message);
    }
  };
}
