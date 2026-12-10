/* ============================================================
   OpenCell-OS — shell logic
   PS4-style home: function bar, labels, content tiles,
   full-screen list screens, DualShock 4 integration.
   Original code (MIT). No third-party assets.
   ============================================================ */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);

  /* ----------------------------- state ----------------------------- */

  const PLAYER_COLORS = [
    [47, 123, 255],
    [255, 59, 59],
    [52, 211, 110],
    [255, 105, 180],
  ];
  const PLAYER_NAMES = ['Синий', 'Красный', 'Зелёный', 'Розовый'];
  const LOCALES = { ru: 'ru-RU', en: 'en-GB', de: 'de-DE', es: 'es-ES', ja: 'ja-JP', fr: 'fr-FR' };

  const THEMES = [
    { id: 'ember', name: 'Закат (по умолчанию)' },
    { id: 'blue', name: 'OpenCell Blue' },
    { id: 'violet', name: 'Violet' },
    { id: 'green', name: 'Forest' },
    { id: 'midnight', name: 'Midnight' },
  ];

  const State = {
    lang: 'ru',
    profile: 'Player 1',
    theme: 'ember',
    mode: 'boot',            // boot | welcome | setup | home | list | pad
    prevMode: 'home',
    focus: 'func',           // games | func | apps
    fi: 0,
    ai: 0,
    gi: 0,
    games: [],
    status: null,
    settings: { sound: true, rumble: true, led: 80, mapping: 'ds4' },
    listStack: [],
    li: 0,
    quick: false,
    qi: 0,
    dialog: false,
    booted: false,
    apiOnline: false,
  };

  let homeWave = null;
  let welcomeWave = null;
  let setupWave = null;
  let listWave = null;
  let padWave = null;
  let toastTimer = 0;
  let dialogActions = Object.create(null);
  let lastMove = 0;
  let prevButtons = [];
  let padWasConnected = false;
  let setupPadText = '';

  /* ---------------------------- helpers ---------------------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wrap(v, n) { return ((v % n) + n) % n; }

  function fmtBytes(n) {
    if (!n || n < 0) return '—';
    const u = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return n.toFixed(n >= 10 || i === 0 ? 0 : 1) + ' ' + u[i];
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2300);
  }

  function hash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  const PALETTES = [
    ['#1c3f8f', '#4aa6ff'],
    ['#3d2a1d', '#c08a52'],
    ['#2a2340', '#8f7ad6'],
    ['#5a1a15', '#e06040'],
    ['#1d4d2a', '#63c06b'],
    ['#4a1d3f', '#d66fb0'],
    ['#164a55', '#4fd1d1'],
  ];

  function initials(title) {
    return String(title || 'PS3')
      .replace(/[^\p{L}\p{N} ]/gu, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0))
      .join('')
      .toUpperCase() || 'PS3';
  }

  function waveTheme(name) {
    return name === 'ember' ? 'ember' : name;
  }

  /* --------------------------- home model -------------------------- */

  const FUNCS = [
    { id: 'notifications', icon: 'bell', label: 'Уведомления', open: openNotifications },
    { id: 'friends', icon: 'friends', label: 'Друзья', open: openFriends },
    { id: 'party', icon: 'party', label: 'Вечеринка', open: openParty },
    { id: 'messages', icon: 'mail', label: 'Сообщения', open: openMessages },
    { id: 'profile', icon: 'user', label: 'Профиль', open: openProfileScreen },
    { id: 'trophies', icon: 'trophy', label: 'Трофеи', open: openTrophies },
    { id: 'settings', icon: 'settings', label: 'Настройки', open: openSettings },
    { id: 'power', icon: 'power', label: 'Питание', open: () => openList('Питание', powerRows) },
  ];

  const APPS = [
    { id: 'store', icon: 'store', label: 'Store', color: ['#2f63d8', '#16347e'], open: openStore },
    { id: 'library', icon: 'package', label: 'Библиотека', color: ['#2b4c8f', '#16295a'], open: openLibrary },
    { id: 'browser', icon: 'browser', label: 'Браузер', color: ['#1f6f8b', '#0d3446'], open: openBrowserApp },
    { id: 'gallery', icon: 'image', label: 'Галерея', color: ['#8a4a1f', '#4a2410'], open: openGallery },
    { id: 'music', icon: 'music', label: 'Музыка', color: ['#6b2f8a', '#341747'], open: openMusic },
    { id: 'themes', icon: 'palette', label: 'Темы', color: ['#2b7a8a', '#123c47'], open: openThemes },
    { id: 'controllers', icon: 'controller', label: 'Контроллеры', color: ['#2f6b4a', '#143522'], open: openPad },
    { id: 'pkg', icon: 'download', label: 'Установить PKG', color: ['#7a5c1f', '#3a2a0c'], open: installPkgDialog },
    { id: 'rpcs3', icon: 'play', label: 'RPCS3', color: ['#8a2f2f', '#431111'], open: () => openList('RPCS3', rpcs3Rows) },
  ];

  /* ---------------------------- render home ------------------------ */

  const funcBar = $('#funcBar');
  const appsRow = $('#appsRow');
  const gamesWrap = $('#gamesWrap');

  function renderFuncs() {
    funcBar.innerHTML = FUNCS.map(
      (f, i) =>
        '<button class="fn" data-i="' + i + '" aria-label="' + esc(f.label) + '">' +
        '<span class="fn-ico">' + icon(f.icon) + '</span></button>'
    ).join('');
  }

  function renderApps() {
    appsRow.innerHTML = APPS.map(
      (a, i) =>
        '<button class="tile app" data-i="' + i + '">' +
        '<span class="tile-ico" style="background:linear-gradient(160deg,' + a.color[0] + ',' + a.color[1] + ')">' +
        icon(a.icon) + '</span>' +
        '<span class="tile-label">' + esc(a.label) + '</span></button>'
    ).join('');
  }

  function renderGames() {
    if (!State.games.length) {
      gamesWrap.classList.add('hidden');
      return;
    }
    gamesWrap.classList.remove('hidden');

    $('#gamesRow').innerHTML = State.games.slice(0, 40).map((g, i) => {
      const p = g.cover || PALETTES[hash(g.title || g.id) % PALETTES.length];
      return (
        '<button class="tile game" data-i="' + i + '">' +
        '<span class="tile-ico" style="background:linear-gradient(155deg,' + p[0] + ',' + p[1] + ')">' +
        '<span class="cover-initials">' + esc(initials(g.title)) + '</span></span>' +
        '<span class="tile-label">' + esc(g.title || g.id) + '</span></button>'
      );
    }).join('');
  }

  function homeOrder() {
    return State.games.length ? ['games', 'func', 'apps'] : ['func', 'apps'];
  }

  function ensureFocusVisible() {
    const order = homeOrder();
    if (order.indexOf(State.focus) < 0) State.focus = 'func';
  }

  function updateHome() {
    ensureFocusVisible();
    Array.prototype.forEach.call(funcBar.children, (el, i) => {
      el.classList.toggle('sel', State.focus === 'func' && i === State.fi);
    });
    Array.prototype.forEach.call(appsRow.children, (el, i) => {
      el.classList.toggle('sel', State.focus === 'apps' && i === State.ai);
    });
    Array.prototype.forEach.call($('#gamesRow').children, (el, i) => {
      el.classList.toggle('sel', State.focus === 'games' && i === State.gi);
    });

    $('#funcLabel').textContent = FUNCS[State.fi].label;

    const fsel = funcBar.children[State.fi];
    if (fsel) {
      const r = fsel.getBoundingClientRect();
      if (r.width) $('#funcLabel').style.left = (r.left + r.width / 2) + 'px';
    }

    const active =
      State.focus === 'games' ? $('#gamesRow').children[State.gi] :
      State.focus === 'apps' ? appsRow.children[State.ai] :
      funcBar.children[State.fi];
    if (active && active.scrollIntoView) {
      try {
        active.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      } catch (e) { /* ignore */ }
    }
  }

  function moveArea(d) {
    if (State.focus === 'func') State.fi = wrap(State.fi + d, FUNCS.length);
    else if (State.focus === 'apps') State.ai = wrap(State.ai + d, APPS.length);
    else if (State.games.length) State.gi = wrap(State.gi + d, State.games.length);
    updateHome();
    Sound.nav();
  }

  function moveFocus(d) {
    const order = homeOrder();
    let i = order.indexOf(State.focus);
    if (i < 0) i = 0;
    State.focus = order[wrap(i + d, order.length)];
    updateHome();
    Sound.nav();
  }

  function activateHome() {
    if (State.focus === 'func') {
      Sound.ok();
      FUNCS[State.fi].open();
    } else if (State.focus === 'apps') {
      Sound.ok();
      APPS[State.ai].open();
    } else if (State.games.length) {
      launchGame(State.games[State.gi]);
    }
  }

  /* ---------------------------- list screens ----------------------- */

  function openList(title, rowsFn) {
    State.listStack.push({ title: title, rowsFn: rowsFn });
    State.li = 0;
    State.mode = 'list';
    $('#listScreen').classList.remove('hidden');
    if (!listWave) {
      listWave = createWave($('#listWave'), { theme: 'blue' });
      listWave.start();
    } else {
      listWave.resize();
    }
    renderList();
    Sound.open();
  }

  function rowHtml(r, i) {
    if (typeof r.group === 'string') return '<div class="lrow group">' + esc(r.group) + '</div>';
    const right =
      typeof r.check === 'boolean'
        ? '<span class="lrow-check' + (r.check ? ' on' : '') + '">' + (r.check ? icon('check') : '') + '</span>'
        : r.value
          ? '<span class="lrow-value">' + esc(r.value) + '</span>'
          : '';
    return (
      '<button class="lrow' + (r.danger ? ' danger' : '') + '" data-i="' + i + '">' +
      '<span class="lrow-ico">' + icon(r.icon || 'info') + '</span>' +
      '<span class="lrow-label">' + esc(r.label) + '</span>' + right + '</button>'
    );
  }

  function selectable(rows, i) {
    if (!rows.length) return 0;
    i = clamp(i, 0, rows.length - 1);
    for (let k = 0; k < rows.length; k++) {
      const j = (i + k) % rows.length;
      if (typeof rows[j].group !== 'string') return j;
    }
    return 0;
  }

  function renderList() {
    const top = State.listStack[State.listStack.length - 1];
    if (!top) return;
    const rows = top.rowsFn();
    top.rows = rows;
    $('#listTitle').textContent = top.title;
    $('#listBody').innerHTML = rows.map(rowHtml).join('');
    State.li = selectable(rows, State.li);
    paintList();
  }

  function paintList() {
    const top = State.listStack[State.listStack.length - 1];
    if (!top || !top.rows) return;
    Array.prototype.forEach.call($('#listBody').querySelectorAll('.lrow[data-i]'), (el) => {
      const i = +el.dataset.i;
      el.classList.toggle('sel', i === State.li);
    });
    const sel = $('#listBody').querySelector('.lrow[data-i="' + State.li + '"]');
    if (sel && sel.scrollIntoView) {
      try { sel.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    }
  }

  function moveList(d) {
    const top = State.listStack[State.listStack.length - 1];
    if (!top || !top.rows) return;
    const rows = top.rows;
    let i = State.li;
    for (let n = 0; n < rows.length; n++) {
      i = wrap(i + d, rows.length);
      if (typeof rows[i].group !== 'string') break;
    }
    State.li = i;
    paintList();
    Sound.nav();
  }

  function activateList() {
    const top = State.listStack[State.listStack.length - 1];
    if (!top || !top.rows) return;
    const r = top.rows[State.li];
    if (!r || typeof r.group === 'string' || typeof r.action !== 'function') return;
    Sound.ok();
    try { r.action(); } catch (e) { console.error(e); toast('Не удалось выполнить действие'); }
  }

  function closeList() {
    State.listStack.pop();
    if (!State.listStack.length) {
      State.mode = 'home';
      $('#listScreen').classList.add('hidden');
      updateHome();
      Sound.back();
    } else {
      renderList();
      Sound.back();
    }
  }

  /* ---------------------------- dialogs ---------------------------- */

  function openDialog(title, bodyHtml, actions) {
    dialogActions = actions || Object.create(null);
    State.dialog = true;
    $('#dialogTitle').textContent = title;
    $('#dialogBody').innerHTML = bodyHtml;
    $('#dialog').classList.remove('hidden');
    Sound.open();
    setTimeout(() => {
      const first = $('#dialogBody .dlg-row, #dialogBody .setup-start');
      if (first) first.focus();
    }, 40);
  }

  function closeDialog() {
    if (!State.dialog) return;
    State.dialog = false;
    $('#dialog').classList.add('hidden');
    Sound.back();
  }

  function text(html) { return '<div class="dlg-text">' + html + '</div>'; }

  function dialogButtons() {
    return Array.prototype.slice.call($('#dialogBody').querySelectorAll('.dlg-row, .setup-start'));
  }

  function cycleDialog(d) {
    const list = dialogButtons();
    if (!list.length) return;
    let i = list.indexOf(document.activeElement);
    i = i < 0 ? 0 : wrap(i + d, list.length);
    list[i].focus();
    Sound.nav();
  }

  /* --------------------------- function screens -------------------- */

  function openNotifications() {
    openList('Уведомления', () => [
      { group: 'Сегодня' },
      { icon: 'trophy', label: 'Получен трофей «Первые шаги»', value: 'Gran Turismo 6' },
      { icon: 'users', label: 'Player 2 приглашает в вечеринку', value: '5 мин' },
      { icon: 'download', label: 'Загрузка завершена: Demon\u2019s Souls', value: '8.4 ГБ' },
      { group: 'Ранее' },
      { icon: 'update', label: 'Доступно обновление OpenCell-OS', value: 'v0.1.0' },
      { icon: 'controller', label: 'DualShock 4 подключён по USB', value: 'P1' },
      { group: '' },
      { icon: 'settings', label: 'Настройки уведомлений', action: openSettings },
    ]);
  }

  function openFriends() {
    openList('Друзья', () => [
      { group: 'В сети · 2' },
      { icon: 'user', label: 'Player 2', value: 'Gran Turismo 6' },
      { icon: 'user', label: 'Player 3', value: 'The Last of Us' },
      { group: 'Не в сети · 1' },
      { icon: 'user', label: 'Player 4', value: '2 дня назад' },
      { group: '' },
      { icon: 'friends', label: 'Пригласить друга', action: () => toast('Откройте OpenCell Network для приглашений') },
    ]);
  }

  function openParty() {
    openList('Вечеринка', () => [
      { icon: 'party', label: 'Создать вечеринку', action: () => toast('Вечеринка создана (демо)') },
      { icon: 'friends', label: 'Пригласить друзей', action: () => toast('Список друзей пуст') },
      { icon: 'volume', label: 'Микрофон', check: false, action: () => toast('Микрофон не подключён') },
      { icon: 'controller', label: 'Голосовое управление', check: true, action: () => toast('Голосовое управление включено') },
    ]);
  }

  function openMessages() {
    openList('Сообщения', () => [
      { group: 'Диалоги' },
      { icon: 'user', label: 'Player 2', value: 'Го в GT6?' },
      { icon: 'user', label: 'Player 3', value: 'Скинь скриншот' },
      { group: '' },
      {
        icon: 'mail', label: 'Новое сообщение', action: () =>
          openDialog('Сообщение', text('Отправка сообщений появится в следующей сборке.'))
      },
    ]);
  }

  function openProfileScreen() {
    openList('Профиль', () => [
      { icon: 'user', label: State.profile, value: 'локальный профиль' },
      { icon: 'trophy', label: 'Трофеи', value: '12 / 48' },
      { icon: 'controller', label: 'Игрок', value: 'P' + currentPlayer() },
      { icon: 'palette', label: 'Тема', value: themeName(State.theme) },
      { group: '' },
      { icon: 'save', label: 'Изменить имя', action: renameProfile },
      { icon: 'power', label: 'Сменить пользователя', action: () => toast('Локальные профили: Player 1') },
    ]);
  }

  function renameProfile() {
    openDialog(
      'Имя профиля',
      text('Введите имя профиля (до 16 символов).') +
        '<div style="padding:0 14px 12px"><input id="renameInput" class="setup-input" maxlength="16" value="' +
        esc(State.profile) + '"></div>' +
        '<div style="padding:0 10px 12px"><button class="setup-start" data-act="saveName">Сохранить</button></div>',
      {
        saveName: function () {
          const el = $('#renameInput');
          State.profile = ((el && el.value.trim()) || 'Player 1').slice(0, 16);
          localStorage.setItem('opencell.profile', State.profile);
          closeDialog();
          renderList();
          toast('Профиль: ' + State.profile);
        },
      }
    );
    setTimeout(() => { const i = $('#renameInput'); if (i) { i.focus(); i.select(); } }, 60);
  }

  function openTrophies() {
    openList('Трофеи', () => [
      { group: 'Прогресс' },
      { icon: 'trophy', label: 'Платина', value: '0' },
      { icon: 'trophy', label: 'Золото', value: '1' },
      { icon: 'trophy', label: 'Серебро', value: '3' },
      { icon: 'trophy', label: 'Бронза', value: '8' },
      { group: '' },
      { icon: 'game', label: 'Gran Turismo 6', value: '7 / 20' },
      { icon: 'game', label: 'Demon\u2019s Souls', value: '5 / 28' },
      { icon: 'info', label: 'Синхронизация трофеев', action: () => toast('Синхронизация недоступна в демо') },
    ]);
  }

  /* ---------------------------- settings --------------------------- */

  function themeName(id) {
    const t = THEMES.find((x) => x.id === id);
    return t ? t.name : id;
  }

  function openSettings() {
    openList('Настройки', () => [
      { group: 'Система' },
      { icon: 'info', label: 'Информация о системе', value: 'v0.1.0', action: systemInfo },
      { icon: 'monitor', label: 'Дисплей и звук', action: () => openList('Дисплей и звук', displayRows) },
      { icon: 'update', label: 'Обновление ПО', value: 'актуально', action: () => toast('Установлена последняя версия') },
      { group: 'Контроллеры' },
      { icon: 'controller', label: 'DualShock 4', value: 'открыть', action: openPad },
      { icon: 'bluetooth', label: 'Bluetooth', action: () => openList('Bluetooth', btRows) },
      { icon: 'palette', label: 'Световая панель', value: 'P' + currentPlayer(), action: () => openList('Световая панель DS4', ledRows) },
      { icon: 'rumble', label: 'Вибрация', check: State.settings.rumble, action: toggleRumble },
      { group: 'Игры' },
      { icon: 'play', label: 'RPCS3', action: () => openList('RPCS3', rpcs3Rows) },
      { icon: 'cpu', label: 'Производительность', action: () => openList('Производительность', perfRows) },
      { icon: 'hdd', label: 'Хранилище', value: storageValue(), action: storageInfo },
      { group: 'Персонализация' },
      { icon: 'palette', label: 'Темы', value: themeName(State.theme), action: openThemes },
      { icon: 'volume', label: 'Звуки интерфейса', check: State.settings.sound, action: toggleSound },
      { group: '' },
      { icon: 'power', label: 'Питание', danger: true, action: () => openList('Питание', powerRows) },
    ]);
  }

  function displayRows() {
    return [
      { group: 'Видео' },
      { icon: 'monitor', label: '1920×1080 · 60 Гц', check: true, action: () => toast('Разрешение: 1920×1080') },
      { icon: 'monitor', label: '1280×720 · 60 Гц', check: false, action: () => toast('Разрешение: 1280×720') },
      { icon: 'monitor', label: 'Авто (HDMI)', check: false, action: () => toast('Автоопределение дисплея') },
      { group: 'Звук' },
      { icon: 'volume', label: 'Аудиовыход HDMI', value: 'авто', action: () => toast('Вывод звука: HDMI') },
      { icon: 'volume', label: 'Громкость', value: '70%', action: () => toast('Громкость: 70%') },
    ];
  }

  function btRows() {
    return [
      { icon: 'bluetooth', label: 'Спаривать DualShock 4', action: () => toast('Зажмите Share + PS на контроллере') },
      { icon: 'controller', label: 'Подключённые устройства', value: padConnected() ? '1' : '0', action: openPad },
      { group: '' },
      { icon: 'info', label: 'Как подключить', action: () =>
        openDialog('Bluetooth', text(
          '1. Зажмите <b>Share + PS</b>, пока световая панель не начнёт мигать.<br>' +
          '2. Выберите <b>Wireless Controller</b> в списке устройств.<br>' +
          '3. Контроллер переподключится автоматически.'
        )) },
    ];
  }

  function ledRows() {
    return [
      { group: 'Цвет игрока' },
      { icon: 'controller', label: 'P1 · Синий', check: currentPlayer() === 1, action: () => setPlayer(1) },
      { icon: 'controller', label: 'P2 · Красный', check: currentPlayer() === 2, action: () => setPlayer(2) },
      { icon: 'controller', label: 'P3 · Зелёный', check: currentPlayer() === 3, action: () => setPlayer(3) },
      { icon: 'controller', label: 'P4 · Розовый', check: currentPlayer() === 4, action: () => setPlayer(4) },
      { group: '' },
      { icon: 'display', label: 'Яркость', value: State.settings.led + '%', action: () => toast('Яркость light bar: ' + State.settings.led + '%') },
    ];
  }

  function rpcs3Rows() {
    return [
      { icon: 'play', label: 'Запустить RPCS3', action: () => { const r = API.launch('rpcs3'); toast('Запуск RPCS3…'); if (r && r.demo) setTimeout(() => toast('Демо: rpcs3 не установлен'), 700); } },
      { icon: 'download', label: 'Установить прошивку PS3', action: () => toast('File → Install Firmware в RPCS3 (PS3UPDAT.PUP)') },
      { icon: 'settings', label: 'Рендерер', value: 'Vulkan', action: () => toast('Vulkan с фолбэком на OpenGL') },
      { icon: 'save', label: 'Кэш шейдеров', check: true, action: () => toast('Кэш шейдеров включён') },
      { icon: 'folder', label: 'Открыть лог', value: 'rpcs3.log', action: () => toast('~/.local/state/opencell/rpcs3.log') },
    ];
  }

  function perfRows() {
    return [
      { icon: 'cpu', label: 'Режим производительности', check: true, action: () => toast('Governor: performance') },
      { icon: 'fan', label: 'Turbo Boost', check: true, action: () => toast('Turbo Boost включён') },
      { icon: 'save', label: 'zram + swap', check: true, action: () => toast('zram: zstd, swap включён') },
      { icon: 'display', label: 'Лимит FPS', value: '60', action: () => toast('Лимит FPS: 60') },
    ];
  }

  function powerRows() {
    return [
      { icon: 'power', label: 'Выключить консоль', danger: true, action: () => powerAction('shutdown') },
      { icon: 'update', label: 'Перезагрузить', danger: true, action: () => powerAction('reboot') },
      { icon: 'display', label: 'Ждущий режим', action: () => powerAction('sleep') },
      { group: '' },
      { icon: 'info', label: 'Действия выполняются демоном opencelld', action: () => toast('systemctl poweroff / reboot / suspend') },
    ];
  }

  function powerAction(action) {
    const label = action === 'shutdown' ? 'Выключение…' : action === 'reboot' ? 'Перезагрузка…' : 'Ждущий режим…';
    toast(label);
    API.power(action);
  }

  function toggleRumble() {
    State.settings.rumble = !State.settings.rumble;
    persist();
    renderList();
    toast('Вибрация: ' + (State.settings.rumble ? 'вкл' : 'выкл'));
  }

  function toggleSound() {
    State.settings.sound = !State.settings.sound;
    Sound.setEnabled(State.settings.sound);
    persist();
    renderList();
    toast('Звуки: ' + (State.settings.sound ? 'вкл' : 'выкл'));
  }

  function systemInfo() {
    const st = State.status || {};
    openDialog(
      'Информация о системе',
      text(
        '<b>OpenCell-OS v0.1.0</b> · early beta<br>' +
        'Хост: ' + esc(st.hostname || 'opencell') + '<br>' +
        'Демон: ' + (State.apiOnline ? 'подключён' : 'демо-режим') + '<br>' +
        'RPCS3: ' + (st.rpcs3 && st.rpcs3.running ? 'запущен' : 'не запущен') + '<br>' +
        'Контроллер: ' + (padConnected() ? 'DualShock 4 · P' + currentPlayer() : 'не подключён')
      ) +
        '<div style="padding:2px 10px 10px">' +
        '<button class="dlg-row" data-act="lic"><span class="r-ico">' + icon('info') + '</span>Лицензии</button>' +
        '</div>',
      { lic: () => toast('OpenCell-OS: MIT · RPCS3: GPL-2.0-or-later') }
    );
  }

  function storageValue() {
    const s = (State.status && State.status.storage) || {};
    return s.total ? fmtBytes(s.free) + ' свободно' : '—';
  }

  function storageInfo() {
    const s = (State.status && State.status.storage) || {};
    openDialog(
      'Хранилище',
      text(
        'Всего: <b>' + fmtBytes(s.total || 0) + '</b><br>' +
        'Свободно: <b>' + fmtBytes(s.free || 0) + '</b><br>' +
        'Игры: <code>~/Games/PS3</code><br>USB: <code>/media</code>, <code>/run/media</code>'
      )
    );
  }

  /* --------------------------- apps screens ------------------------ */

  function openLibrary() {
    openList('Библиотека PS3', () => {
      const rows = [];
      if (State.games.length) {
        rows.push({ group: 'Игры · ' + State.games.length });
        State.games.forEach((g) => {
          rows.push({
            icon: 'disc',
            label: g.title || g.id,
            value: (g.kind || 'iso').toUpperCase(),
            action: () => launchGame(g),
          });
        });
      } else {
        rows.push({ icon: 'info', label: 'Игры не найдены', value: '—' });
      }
      rows.push({ group: '' });
      rows.push({ icon: 'update', label: 'Обновить библиотеку', action: refreshLibrary });
      rows.push({ icon: 'download', label: 'Установить PKG', action: installPkgDialog });
      return rows;
    });
  }

  function openStore() {
    openList('Store', () => [
      { group: 'OpenCell Network' },
      { icon: 'store', label: 'Магазин homebrew', action: () => external('https://github.com/topics/ps3-homebrew') },
      { icon: 'package', label: 'PS3 Homebrew', action: () => external('https://www.psx-place.com/forums/ps3-homebrew.141/') },
      { icon: 'download', label: 'Установить PKG с USB', action: installPkgDialog },
      { group: '' },
      { icon: 'info', label: 'Прошивки и игры не поставляются', action: () => toast('Используйте только свои дампы') },
    ]);
  }

  function openBrowserApp() {
    Sound.open();
    API.browser('https://duckduckgo.com/');
    toast('Запуск браузера…');
  }

  function external(url) {
    Sound.open();
    API.browser(url);
    toast('Открываю: ' + url);
  }

  function openGallery() {
    openList('Галерея', () => [
      { group: 'Медиа' },
      { icon: 'image', label: 'Скриншоты', value: '0' },
      { icon: 'film', label: 'Записи видео', value: '0' },
      { icon: 'image', label: 'Обои и темы', action: openThemes },
      { group: '' },
      { icon: 'camera', label: 'Сделать скриншот', action: () => toast('Скриншот сохранён (демо)') },
    ]);
  }

  function openMusic() {
    openList('Музыка', () => [
      { group: 'Плейлист' },
      { icon: 'music', label: 'OpenCell Ambient', value: '3:42' },
      { icon: 'music', label: 'Waveform', value: '4:10' },
      { icon: 'music', label: 'Night Drive', value: '5:05' },
      { group: '' },
      { icon: 'play', label: 'Воспроизвести всё', action: () => toast('Воспроизведение (демо)') },
      { icon: 'volume', label: 'Визуализатор', action: () => toast('Визуализатор включён') },
    ]);
  }

  function openThemes() {
    openList('Темы', () => {
      const rows = [{ group: 'Установленные темы' }];
      THEMES.forEach((t) => {
        rows.push({
          icon: 'palette',
          label: t.name,
          check: State.theme === t.id,
          action: () => { applyTheme(t.id); renderList(); toast('Тема: ' + t.name); },
        });
      });
      rows.push({ group: '' });
      rows.push({ icon: 'download', label: 'Установить с USB (.p3t)', action: () => toast('Скопируйте тему на USB и перезапустите скан') });
      return rows;
    });
  }

  function installPkgDialog() {
    openDialog(
      'Установить PKG',
      text(
        'Скопируйте homebrew <code>.pkg</code> на USB (FAT32/exFAT/NTFS), ' +
        'подключите накопитель и выберите пакет.<br><br>' +
        'Демон <code>opencelld</code> распакует пакет в библиотеку. Для PSN-контента ' +
        'нужен ваш собственный <code>.rap</code>. Прошивка PS3 не поставляется.'
      ) +
        '<div style="padding:2px 10px 10px">' +
        '<button class="dlg-row" data-act="usb"><span class="r-ico">' + icon('hdd') + '</span>Проверить USB</button>' +
        '<button class="dlg-row" data-act="rpcs3"><span class="r-ico">' + icon('settings') + '</span>Настройки RPCS3</button>' +
        '</div>',
      {
        usb: () => toast('USB не найден — подключите накопитель'),
        rpcs3: () => { closeDialog(); openList('RPCS3', rpcs3Rows); },
      }
    );
  }

  function launchGame(game) {
    toast('Запуск «' + (game.title || game.id) + '»…');
    const res = API.launch(game.id);
    if (res && res.demo) setTimeout(() => toast('Демо-режим: RPCS3 не установлен'), 900);
  }

  async function refreshLibrary() {
    toast('Сканирование библиотеки…');
    State.games = await API.games();
    renderGames();
    updateHome();
    if (State.mode === 'list') renderList();
    toast('Найдено игр: ' + State.games.length);
  }

  /* ---------------------------- controller -------------------------- */

  function currentPlayer() {
    const p = State.status && State.status.pad && State.status.pad.player;
    return clamp(p || +(localStorage.getItem('opencell.player') || 1), 1, 4);
  }

  function padConnected() {
    return !!(State.status && State.status.pad && State.status.pad.connected);
  }

  function applyPlayerWidget() {
    const pad = State.status && State.status.pad;
    const widget = $('#padWidget');
    if (!widget) return;
    if (!pad || !pad.connected) {
      widget.classList.remove('on');
      $('#padBatt').textContent = '—';
      return;
    }
    const n = currentPlayer();
    const c = PLAYER_COLORS[n - 1];
    widget.classList.add('on');
    widget.style.setProperty('--pad-color', 'rgb(' + c.join(',') + ')');
    $('#padLed').style.background = 'rgb(' + c.join(',') + ')';
    $('#padBatt').textContent = pad.battery != null ? pad.battery + '%' : '—';
    widget.title = (pad.name || 'DualShock 4') + ' · ' + (pad.mode || 'USB') + ' · Игрок ' + n;
  }

  function setPlayer(n) {
    n = clamp(n, 1, 4);
    const c = PLAYER_COLORS[n - 1];
    if (State.status && State.status.pad) {
      State.status.pad.player = n;
      State.status.pad.led = c;
    }
    localStorage.setItem('opencell.player', String(n));
    API.padLed(c, n);
    applyPlayerWidget();
    document.querySelectorAll('#ledDots i').forEach((d, i) => d.classList.toggle('active', i === n - 1));
    Sound.led();
    toast('Игрок ' + n + ' · ' + PLAYER_NAMES[n - 1]);
    if (State.mode === 'list') renderList();
  }

  const PAD_BUTTONS = [
    ['✕', 0], ['○', 1], ['□', 2], ['△', 3],
    ['L1', 4], ['R1', 5], ['L2', 6], ['R2', 7],
    ['Share', 8], ['Options', 9], ['L3', 10], ['R3', 11],
    ['↑', 12], ['↓', 13], ['←', 14], ['→', 15],
    ['PS', 16], ['Pad', 17],
  ];

  function openPad() {
    State.prevMode = State.mode === 'pad' ? State.prevMode : State.mode;
    State.mode = 'pad';
    $('#padScreen').classList.remove('hidden');
    if (!padWave) {
      padWave = createWave($('#padWave'), { theme: 'blue' });
      padWave.start();
    } else {
      padWave.resize();
    }
    const pad = State.status && State.status.pad;
    const conn = $('#padConn');
    if (pad && pad.connected) conn.textContent = (pad.name || 'DualShock 4') + ' · ' + (pad.mode || 'USB');
    else conn.textContent = 'Нет подключения — USB или Share + PS';
    $('#padPlayer').textContent = 'P' + currentPlayer();
    $('#padMode').textContent = (pad && pad.mode) || '—';
    $('#padBattery').textContent = pad && pad.battery != null ? pad.battery + '%' : '—';
    $('#padTouch').textContent = pad && pad.touchpad ? 'поддерживается' : '—';
    $('#padGyro').textContent = pad && pad.gyro ? 'активен' : '—';
    $('#padRumble').textContent = State.settings.rumble ? 'вкл' : 'выкл';
    document.querySelectorAll('#ledDots i').forEach((d, i) => d.classList.toggle('active', i === currentPlayer() - 1));
    $('#padButtons').innerHTML = PAD_BUTTONS.map(
      (b) => '<span class="pad-btn" data-btn="' + b[1] + '">' + b[0] + '</span>'
    ).join('');
    Sound.open();
  }

  function closePad() {
    $('#padScreen').classList.add('hidden');
    State.mode = State.prevMode === 'list' ? 'list' : 'home';
    if (State.mode === 'home') updateHome();
    else if (State.mode === 'list') renderList();
    Sound.back();
  }

  function renderPadLive(gp) {
    const b = gp.buttons;
    document.querySelectorAll('#padButtons .pad-btn').forEach((el) => {
      const i = +el.dataset.btn;
      el.classList.toggle('pressed', !!(b[i] && b[i].pressed));
    });
    const lx = gp.axes[0] || 0;
    const ly = gp.axes[1] || 0;
    const rx = gp.axes[2] || 0;
    const ry = gp.axes[3] || 0;
    if ($('#axisL')) $('#axisL').style.width = Math.round((lx + 1) * 50) + '%';
    if ($('#axisR')) $('#axisR').style.width = Math.round((ly + 1) * 50) + '%';
    if ($('#stickL')) $('#stickL').style.transform = 'translate(' + (lx * 9).toFixed(1) + 'px,' + (ly * 9).toFixed(1) + 'px)';
    if ($('#stickR')) $('#stickR').style.transform = 'translate(' + (rx * 9).toFixed(1) + 'px,' + (ry * 9).toFixed(1) + 'px)';
    if ($('#padTouch')) $('#padTouch').textContent = b[17] && b[17].pressed ? 'нажатие' : 'поддерживается';
    if ($('#padGyro') && gp.pose && gp.pose.hasOrientation) $('#padGyro').textContent = 'активен';
  }

  /* --------------------------- quick menu -------------------------- */

  const QUICK = [
    { label: 'Продолжить', icon: 'play', action: closeQuick },
    { label: 'Контроллеры', icon: 'controller', action: () => { closeQuick(); openPad(); } },
    { label: 'Настройки', icon: 'settings', action: () => { closeQuick(); openSettings(); } },
    { label: 'Темы', icon: 'palette', action: () => { closeQuick(); openThemes(); } },
    { label: 'Питание', icon: 'power', action: () => { closeQuick(); openList('Питание', powerRows); } },
  ];

  function renderQuick() {
    $('#quickList').innerHTML = QUICK.map(
      (q, i) =>
        '<button class="quick-item' + (i === State.qi ? ' sel' : '') + '" data-q="' + i + '">' +
        icon(q.icon) + '<span>' + esc(q.label) + '</span></button>'
    ).join('');
  }

  function openQuick() {
    if (State.quick) return;
    State.quick = true;
    State.qi = 0;
    renderQuick();
    $('#quick').classList.remove('hidden');
    Sound.open();
  }

  function closeQuick() {
    if (!State.quick) return;
    State.quick = false;
    $('#quick').classList.add('hidden');
    Sound.back();
  }

  function moveQuick(d) {
    State.qi = wrap(State.qi + d, QUICK.length);
    renderQuick();
    Sound.nav();
  }

  /* ------------------------------ gamepad -------------------------- */

  function gamepadLoop(now) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
    }

    if (gp) {
      if (!padWasConnected) {
        padWasConnected = true;
        if (State.status && State.status.pad) {
          State.status.pad.connected = true;
          State.status.pad.name = /dualsense/i.test(gp.id) ? 'DualSense' : 'DualShock 4';
          State.status.pad.mode = 'USB/BT';
        }
        applyPlayerWidget();
        if (State.booted) toast('Контроллер подключён: ' + gp.id.slice(0, 36));
      }
      handlePad(gp, now);
      if (State.mode === 'pad') renderPadLive(gp);
      if (setupPadText !== 'подключён') {
        setupPadText = 'подключён';
        $('#setupPadState').textContent = setupPadText;
        $('.setup-pad').classList.remove('off');
      }
    } else {
      if (padWasConnected) {
        padWasConnected = false;
        prevButtons = [];
        if (State.status && State.status.pad) State.status.pad.connected = false;
        applyPlayerWidget();
      }
      if (setupPadText !== 'не найден') {
        setupPadText = 'не найден';
        $('#setupPadState').textContent = setupPadText;
        $('.setup-pad').classList.add('off');
      }
    }

    requestAnimationFrame(gamepadLoop);
  }

  function handlePad(gp, now) {
    const b = gp.buttons.map((x) => !!x.pressed);
    const hit = (i) => b[i] && !prevButtons[i];
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    const dz = 0.6;

    if (State.dialog) {
      if (hit(1)) closeDialog();
      else if (hit(12)) cycleDialog(-1);
      else if (hit(13)) cycleDialog(1);
      else if (hit(0)) {
        const f = document.activeElement;
        if (f && $('#dialogBody').contains(f) && f.click) f.click();
        else { const first = dialogButtons()[0]; if (first) first.click(); }
      }
    } else if (State.quick) {
      if (hit(1) || hit(16)) closeQuick();
      else if (hit(14) || hit(12)) moveQuick(-1);
      else if (hit(15) || hit(13)) moveQuick(1);
      else if (hit(0)) QUICK[State.qi].action();
    } else if (State.mode === 'pad') {
      if (hit(1) || hit(9) || hit(17)) closePad();
    } else if (State.mode === 'list') {
      if (hit(1)) closeList();
      else if (hit(12) || ax < -dz) { if (now - lastMove > 200) { moveList(-1); lastMove = now; } }
      else if (hit(13) || ax > dz) { if (now - lastMove > 200) { moveList(1); lastMove = now; } }
      else if (hit(0)) activateList();
    } else if (State.mode === 'home') {
      if (hit(16)) openQuick();
      else if (hit(9) || hit(17)) openPad();
      else if (hit(1)) Sound.back();
      else if (hit(0)) activateHome();
      else if (hit(14)) moveArea(-1);
      else if (hit(15)) moveArea(1);
      else if (hit(12) || hit(13)) moveFocus(hit(12) ? -1 : 1);
      else if (now - lastMove > 220) {
        if (ax < -dz) { moveArea(-1); lastMove = now; }
        else if (ax > dz) { moveArea(1); lastMove = now; }
        else if (ay < -dz) { moveFocus(-1); lastMove = now; }
        else if (ay > dz) { moveFocus(1); lastMove = now; }
      }
    } else if (State.mode === 'welcome') {
      if (hit(0) || hit(16)) proceedFromWelcome();
    } else if (State.mode === 'setup') {
      if (hit(0)) $('#setupStart').click();
    }

    prevButtons = b;
  }

  /* ------------------------------ clock ---------------------------- */

  function tickClock() {
    const loc = LOCALES[State.lang] || 'ru-RU';
    const now = new Date();
    $('#clock').textContent = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(now);
    $('#date').textContent = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'long' }).format(now);
  }

  /* --------------------------- persistence ------------------------- */

  function persist() {
    try {
      localStorage.setItem('opencell.settings', JSON.stringify(State.settings));
      localStorage.setItem('opencell.theme', State.theme);
    } catch (e) { /* ignore */ }
  }

  function restore() {
    State.lang = localStorage.getItem('opencell.lang') || 'ru';
    State.profile = localStorage.getItem('opencell.profile') || 'Player 1';
    State.theme = localStorage.getItem('opencell.theme') || 'ember';
    try {
      const s = JSON.parse(localStorage.getItem('opencell.settings') || '{}');
      Object.assign(State.settings, s);
    } catch (e) { /* ignore */ }
    Sound.setEnabled(State.settings.sound !== false);
  }

  function applyTheme(name, silent) {
    State.theme = THEMES.some((t) => t.id === name) ? name : 'ember';
    document.body.dataset.theme = State.theme;
    [homeWave, welcomeWave, setupWave].forEach((w) => { if (w) w.setTheme(waveTheme(State.theme)); });
    if (listWave) listWave.setTheme('blue');
    if (padWave) padWave.setTheme('blue');
    persist();
    if (!silent) Sound.ok();
  }

  /* ---------------------------- app flow --------------------------- */

  function showWelcome() {
    State.mode = 'welcome';
    $('#welcome').classList.remove('hidden');
    $('#setup').classList.add('hidden');
    if (welcomeWave) { welcomeWave.resize(); welcomeWave.start(); }
  }

  function showSetup() {
    State.mode = 'setup';
    $('#setup').classList.remove('hidden');
    $('#welcome').classList.add('hidden');
    $('#profileName').value = State.profile;
    if (setupWave) { setupWave.resize(); setupWave.start(); }
    setTimeout(() => { const i = $('#profileName'); if (i) i.focus(); }, 300);
  }

  function proceedFromWelcome() {
    if (State.mode !== 'welcome') return;
    Sound.ok();
    showApp();
  }

  function showApp() {
    $('#welcome').classList.add('hidden');
    $('#setup').classList.add('hidden');
    $('#app').classList.remove('hidden');
    State.mode = 'home';
    State.booted = true;
    State.focus = State.games.length ? 'func' : 'func';

    renderFuncs();
    renderApps();
    renderGames();
    updateHome();
    applyPlayerWidget();

    if (!homeWave) {
      homeWave = createWave($('#wave'), { theme: waveTheme(State.theme) });
    }
    homeWave.resize();
    homeWave.start();
    setTimeout(() => { if (homeWave) homeWave.resize(); }, 300);
  }

  async function loadData() {
    const res = await Promise.all([API.status(), API.games()]);
    State.status = res[0];
    State.games = Array.isArray(res[1]) ? res[1] : [];
    State.apiOnline = !!API.online;

    const p = +localStorage.getItem('opencell.player');
    if (p >= 1 && p <= 4 && State.status && State.status.pad) State.status.pad.player = p;

    applyPlayerWidget();
    const wifi = $('#wifiIco');
    if (wifi) wifi.style.opacity = State.status && State.status.network && State.status.network.connected ? '0.75' : '0.25';

    if (State.booted) {
      renderGames();
      updateHome();
    }
  }

  function bindSetup() {
    document.querySelectorAll('.lang').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.lang').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        State.lang = b.dataset.lang;
        localStorage.setItem('opencell.lang', State.lang);
        tickClock();
        Sound.nav();
      });
    });

    $('#setupStart').addEventListener('click', () => {
      const v = $('#profileName').value.trim();
      State.profile = (v || 'Player 1').slice(0, 16);
      localStorage.setItem('opencell.profile', State.profile);
      localStorage.setItem('opencell.setup', '1');
      Sound.ok();
      showApp();
      toast('Добро пожаловать, ' + State.profile);
    });

    $('#profileName').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('#setupStart').click(); }
    });
  }

  function bindUi() {
    funcBar.addEventListener('click', (e) => {
      const b = e.target.closest('.fn');
      if (!b) return;
      State.focus = 'func';
      State.fi = +b.dataset.i;
      updateHome();
      activateHome();
    });
    funcBar.addEventListener('mouseover', (e) => {
      const b = e.target.closest('.fn');
      if (!b || State.focus !== 'func' || +b.dataset.i === State.fi) return;
      State.fi = +b.dataset.i;
      updateHome();
    });

    appsRow.addEventListener('click', (e) => {
      const b = e.target.closest('.tile');
      if (!b) return;
      State.focus = 'apps';
      State.ai = +b.dataset.i;
      updateHome();
      activateHome();
    });

    $('#gamesRow').addEventListener('click', (e) => {
      const b = e.target.closest('.tile');
      if (!b) return;
      State.focus = 'games';
      State.gi = +b.dataset.i;
      updateHome();
      activateHome();
    });

    $('#listBody').addEventListener('click', (e) => {
      const b = e.target.closest('.lrow[data-i]');
      if (!b) return;
      State.li = +b.dataset.i;
      paintList();
      activateList();
    });

    $('#dialogClose').addEventListener('click', closeDialog);
    $('#dialog').addEventListener('click', (e) => { if (e.target === $('#dialog')) closeDialog(); });
    $('#dialogBody').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const fn = dialogActions[b.dataset.act];
      if (fn) fn();
    });

    $('#padClose').addEventListener('click', closePad);
    $('#padScreen').addEventListener('click', (e) => { if (e.target === $('#padScreen')) closePad(); });
    $('#quick').addEventListener('click', (e) => { if (e.target === $('#quick')) closeQuick(); });
    $('#quickList').addEventListener('click', (e) => {
      const b = e.target.closest('.quick-item');
      if (!b) return;
      State.qi = +b.dataset.q;
      QUICK[State.qi].action();
    });

    document.querySelectorAll('#ledDots i').forEach((d, i) => {
      d.addEventListener('click', (e) => { e.stopPropagation(); setPlayer(i + 1); });
    });

    window.addEventListener('resize', () => {
      [homeWave, welcomeWave, setupWave, listWave, padWave].forEach((w) => { if (w) w.resize(); });
    });
    window.addEventListener('gamepadconnected', (e) => {
      Sound.led();
      toast('DualShock 4 подключён: ' + e.gamepad.id.slice(0, 36));
    });
    window.addEventListener('gamepaddisconnected', () => toast('Контроллер отключён'));
    document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });
  }

  function bindKeys() {
    window.addEventListener('keydown', (e) => {
      Sound.unlock();
      const k = e.key;

      if (State.mode === 'boot') return;

      if (State.mode === 'welcome') {
        if (k === 'Enter' || k === ' ' || k === 'Escape') { e.preventDefault(); proceedFromWelcome(); }
        return;
      }

      if (State.mode === 'setup') {
        if (k === 'Enter' && document.activeElement !== $('#profileName')) { e.preventDefault(); $('#setupStart').click(); }
        return;
      }

      if (State.dialog) {
        if (k === 'Escape') { e.preventDefault(); closeDialog(); }
        else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); cycleDialog(k === 'ArrowDown' ? 1 : -1); }
        else if (k === 'Enter') {
          const f = document.activeElement;
          if (f && $('#dialogBody').contains(f) && f.click) { e.preventDefault(); f.click(); }
          else { const first = dialogButtons()[0]; if (first) { e.preventDefault(); first.click(); } }
        }
        return;
      }

      if (State.quick) {
        if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); closeQuick(); }
        else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); moveQuick(-1); }
        else if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); moveQuick(1); }
        else if (k === 'Enter' || k === ' ') { e.preventDefault(); QUICK[State.qi].action(); }
        return;
      }

      if (State.mode === 'pad') {
        if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); closePad(); }
        return;
      }

      if (State.mode === 'list') {
        if (k === 'ArrowDown') { e.preventDefault(); moveList(1); }
        else if (k === 'ArrowUp') { e.preventDefault(); moveList(-1); }
        else if (k === 'Enter' || k === ' ') { e.preventDefault(); activateList(); }
        else if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); closeList(); }
        else if (k === 'F5') { e.preventDefault(); setPlayer(currentPlayer() % 4 + 1); }
        return;
      }

      // home
      switch (k) {
        case 'ArrowLeft': e.preventDefault(); moveArea(-1); break;
        case 'ArrowRight': e.preventDefault(); moveArea(1); break;
        case 'ArrowUp': e.preventDefault(); moveFocus(-1); break;
        case 'ArrowDown': e.preventDefault(); moveFocus(1); break;
        case 'Enter': case ' ': e.preventDefault(); activateHome(); break;
        case 'Escape': case 'Backspace': e.preventDefault(); Sound.back(); break;
        case 'F1': e.preventDefault(); openQuick(); break;
        case 'F3': e.preventDefault(); installPkgDialog(); break;
        case 'F5': e.preventDefault(); setPlayer(currentPlayer() % 4 + 1); break;
        default: break;
      }
    });
  }

  function boot() {
    restore();
    applyTheme(State.theme, true);
    tickClock();
    setInterval(tickClock, 1000);

    $('#wifiIco').innerHTML = icon('wifi');
    $('#padIco').innerHTML = icon('controller');

    if (!welcomeWave) { welcomeWave = createWave($('#welcomeWave'), { theme: waveTheme(State.theme) }); }
    if (!setupWave) { setupWave = createWave($('#setupWave'), { theme: waveTheme(State.theme) }); }

    bindSetup();
    bindUi();
    bindKeys();

    loadData();
    requestAnimationFrame(gamepadLoop);

    setTimeout(() => {
      $('#boot').classList.add('done');
      setTimeout(() => { $('#boot').style.display = 'none'; }, 700);

      if (localStorage.getItem('opencell.setup')) showWelcome();
      else showSetup();
    }, 1900);
  }

  boot();
})();
