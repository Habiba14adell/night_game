'use strict';

// Only the room link contains the key. The relay sees the room ID and ciphertext.
function openRoomRelay(id, secret, isHost, receive, onStatus) {
  if (!window.mqtt) {
    onStatus(false);
    return null;
  }
  const keyBytes = Uint8Array.from(secret.replaceAll('-', '').match(/../g), byte => parseInt(byte, 16));
  const key = crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const prefix = 'stop-family/v1/' + id + '/';
  const outgoing = prefix + (isHost ? 'state' : 'join');
  const incoming = prefix + (isHost ? 'join' : 'state');
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const additionalData = topic => encoder.encode(topic);
  const client = window.mqtt.connect('wss://broker.emqx.io:8084/mqtt', {
    reconnectPeriod: 3000, connectTimeout: 7000, queueQoSZero: false,
    resubscribe: false, timerVariant: 'native'
  });
  let ready = false;
  client.on('connect', () => {
    client.subscribe(incoming, (error, granted) => {
      ready = !error && granted?.[0]?.qos === 0 && client.connected;
      onStatus(ready);
    });
  });
  function offline() {
    ready = false;
    onStatus(false);
  }
  client.on('close', offline);
  client.on('error', offline);
  client.on('message', async (topic, payload) => {
    if (topic !== incoming || payload.length < 29 || payload.length > 65536) return;
    let message;
    try {
      const iv = payload.subarray(0, 12);
      const cipher = payload.subarray(12);
      const clear = await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: additionalData(topic)}, await key, cipher);
      message = JSON.parse(decoder.decode(clear));
    } catch {
      return;
    }
    receive(message);
  });
  return {
    async send(message) {
      if (!ready) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const bytes = encoder.encode(JSON.stringify(message));
      const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: additionalData(outgoing)}, await key, bytes);
      const packet = new Uint8Array(iv.length + cipher.byteLength);
      packet.set(iv);
      packet.set(new Uint8Array(cipher), iv.length);
      if (ready && client.connected) client.publish(outgoing, packet);
    }
  };
}

