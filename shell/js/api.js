/* OpenCell-OS — client for the opencelld host daemon, with demo fallback */
(function () {
  const BASE = 'http://127.0.0.1:8642/api';
  const TIMEOUT = 1200;
  let online = false;

  const MOCK_GAMES = [
    { id: 'BLUS30443', title: 'Gran Turismo 6', kind: 'iso', size: 14.2e9, cover: ['#1c3f8f', '#4aa6ff'] },
    { id: 'BCUS98174', title: 'The Last of Us', kind: 'folder', size: 26.1e9, cover: ['#3d2a1d', '#c08a52'] },
    { id: 'BLUS30109', title: "Demon's Souls", kind: 'folder', size: 8.4e9, cover: ['#2a2340', '#8f7ad6'] },
    { id: 'BCUS98111', title: 'God of War III', kind: 'iso', size: 34.7e9, cover: ['#5a1a15', '#e06040'] },
    { id: 'NPEB01234', title: 'Journey', kind: 'pkg', size: 1.1e9, cover: ['#6b4a1f', '#ffcf7a'] },
    { id: 'BLES01789', title: 'Minecraft: PS3 Edition', kind: 'folder', size: 0.9e9, cover: ['#1d4d2a', '#63c06b'] },
  ];

  const MOCK_STATUS = {
    version: '0.1.0',
    hostname: 'opencell',
    uptime: 3600,
    rpcs3: null,
    pad: {
      connected: true,
      name: 'DualShock 4',
      player: 1,
      battery: 87,
      mode: 'USB',
      led: [47, 123, 255],
      rumble: true,
      touchpad: true,
      gyro: true,
    },
    network: { connected: true, type: 'ethernet' },
    storage: { total: 512e9, free: 341e9 },
    theme: 'default',
  };

  async function req(path, options, timeout) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, timeout || TIMEOUT);
    try {
      const res = await fetch(BASE + path, Object.assign({ signal: ctrl.signal, headers: { 'Content-Type': 'application/json' } }, options || {}));
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      online = true;
      return await res.json();
    } catch (e) {
      clearTimeout(timer);
      online = false;
      return null;
    }
  }

  window.API = {
    get online() { return online; },

    async status() {
      const r = await req('/status');
      return r || MOCK_STATUS;
    },

    async games() {
      const r = await req('/games');
      return r && Array.isArray(r.games) ? r.games : MOCK_GAMES.slice();
    },

    async launch(id) {
      const r = await req('/launch', { method: 'POST', body: JSON.stringify({ id: id }) });
      return r || { ok: true, demo: true };
    },

    async installPkg() {
      const r = await req('/install-pkg', { method: 'POST', body: '{}' });
      return r || { ok: false, demo: true };
    },

    async themes() {
      const r = await req('/themes');
      return r && Array.isArray(r.themes) ? r.themes : [];
    },

    async setTheme(name) {
      return (await req('/themes/apply', { method: 'POST', body: JSON.stringify({ name: name }) })) || { ok: true, demo: true };
    },

    async padLed(rgb, player) {
      return (
        (await req('/pad/led', { method: 'POST', body: JSON.stringify({ rgb: rgb, player: player }) })) ||
        { ok: true, demo: true }
      );
    },

    async padRumble(strength) {
      return (await req('/pad/rumble', { method: 'POST', body: JSON.stringify({ strength: strength }) })) || { ok: true, demo: true };
    },

    async settings() {
      return (await req('/settings')) || { ok: true, settings: {} };
    },

    async saveSettings(patch) {
      return (await req('/settings', { method: 'POST', body: JSON.stringify(patch) })) || { ok: true, demo: true };
    },

    async power(action) {
      return (await req('/power', { method: 'POST', body: JSON.stringify({ action: action }) })) || { ok: true, demo: true };
    },

    async browser(url) {
      return (await req('/browser', { method: 'POST', body: JSON.stringify({ url: url }) })) || { ok: true, demo: true };
    },
  };
})();
