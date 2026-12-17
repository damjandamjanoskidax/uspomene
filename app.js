/*
 * Uspomene sa putovanja – stranica albuma.
 * Link sa stikera izgleda ovako:  .../?m=<kod magneta>
 * Pozivnica za saputnike:         .../?m=<kod magneta>&k=<ključ>
 */
(function () {
  'use strict';

  const CFG = Object.assign({ NAZIV: 'Uspomene sa putovanja', MAX_VIDEO_MB: 500 }, window.USPOMENE_CONFIG || {});
  const app = document.getElementById('app');

  // ============================ pomoćne stvari ============================

  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    camera: '<path d="M14.5 4h-5L7.5 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  };

  function svg(name, size) {
    const s = size || 20;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[name] + '</svg>';
  }
  function ic(name, size) {
    const s = document.createElement('span');
    s.className = 'ic';
    s.innerHTML = svg(name, size);
    return s;
  }

  /** Pravi HTML element. Tekst se uvek ubacuje kao tekst (nikad kao HTML). */
  function el(tag, attrs) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else if (k === 'value') n.value = v;
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (let i = 2; i < arguments.length; i++) append(n, arguments[i]);
    return n;
  }
  function append(n, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) return c.forEach((x) => append(n, x));
    n.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function input(attrs) {
    return el('input', Object.assign({ class: 'input', type: 'text' }, attrs));
  }
  function field(label, control, hint) {
    return el('label', { class: 'field' }, el('span', null, label), control, hint ? el('small', null, hint) : null);
  }

  function plural(n, one, few, many) {
    const a = n % 10;
    const b = n % 100;
    if (a === 1 && b !== 11) return one;
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
    return many;
  }

  function fmtDate(t) {
    try {
      return new Date(t).toLocaleDateString('sr-Latn-RS', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (_) {
      return new Date(t).toLocaleDateString();
    }
  }

  const mem = {
    get(k) { try { return localStorage.getItem('uspomene:' + k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem('uspomene:' + k, v); } catch (_) { /* privatni režim */ } },
    del(k) { try { localStorage.removeItem('uspomene:' + k); } catch (_) { /* privatni režim */ } },
  };

  let toastTimer = null;
  function toast(msg) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = el('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 3200);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = el('textarea', { style: 'position:fixed;opacity:0' });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast('Kopirano');
  }

  function baseUrl() {
    return new URL('./', location.href).href;
  }

  let locks = 0;
  function lockScroll() { if (locks++ === 0) document.body.classList.add('locked'); }
  function unlockScroll() { if (--locks <= 0) { locks = 0; document.body.classList.remove('locked'); } }

  /** Prozor koji izlazi odozdo (na telefonu) ili na sredini (na računaru). */
  function openSheet(build, opts) {
    opts = opts || {};
    const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
    const overlay = el('div', { class: 'overlay' }, sheet);
    let closed = false;
    function close(force) {
      if (closed) return;
      if (force !== true && opts.canClose && !opts.canClose()) return;
      closed = true;
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      unlockScroll();
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    sheet.append(
      el('div', { class: 'airmail' }),
      el('button', { class: 'close-x', type: 'button', 'aria-label': 'Zatvori', onclick: () => close() }, ic('x'))
    );
    build(sheet, close);
    document.body.append(overlay);
    lockScroll();
    document.addEventListener('keydown', onKey);
    return close;
  }

  // ================================ stanje ================================

  const S = {
    id: null,
    album: null,
    media: [],
    role: null,
    key: null,
    inviteKey: null,
    welcome: null, // 'created' | 'invited'
    previews: new Map(), // lokalni pregled upravo poslatih slika
    uploading: false,
    gridEl: null,
    countEl: null,
  };

  window.addEventListener('beforeunload', (e) => {
    if (S.uploading) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ================================ ekrani ================================

  function main() {
    if (Api.demo) {
      document.body.prepend(el('div', { class: 'demo-banner' }, 'DEMO – sve što dodaš ostaje samo u ovom pregledaču'));
    }
    const p = new URLSearchParams(location.search);
    const id = (p.get('m') || '').trim().toLowerCase();
    const k = p.get('k');
    if (k) {
      S.inviteKey = k;
      p.delete('k');
      const q = p.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
    }
    if (!id) return renderLanding();
    S.id = id;
    loadAlbum();
  }

  function renderLoading(text) {
    app.replaceChildren(
      el('div', { class: 'center' }, el('div', null, el('div', { class: 'spinner' }), el('p', null, text || 'Otvaram album…')))
    );
  }

  function renderMessage(eyebrow, title, text, actions) {
    app.replaceChildren(
      el('div', { class: 'screen' },
        el('div', { class: 'postcard' },
          el('div', { class: 'airmail' }),
          el('div', { class: 'body' },
            el('p', { class: 'eyebrow dark' }, eyebrow),
            el('h1', null, title),
            el('p', { class: 'lead' }, text),
            actions || null)))
    );
  }

  function renderLanding() {
    document.title = CFG.NAZIV;
    const steps = [
      ['Prisloni telefon uz magnet', 'Na poleđini magneta je mali NFC stiker. Ne treba nikakva aplikacija.'],
      ['Otvara se album sa putovanja', 'Slike i video snimci sa tog puta, na jednom mestu.'],
      ['Saputnici dodaju svoje', 'Ko dobije link-pozivnicu, dodaje svoje slike. Svako ih čuva na sopstvenom Google Drive-u.'],
    ];
    app.replaceChildren(
      el('div', { class: 'landing' },
        el('div', { class: 'airmail' }),
        el('section', { class: 'landing-hero' },
          el('div', { class: 'stamp', 'aria-hidden': 'true' }, el('span', null, '✈')),
          el('p', { class: 'eyebrow dark' }, CFG.NAZIV),
          el('h1', null, 'Svaki magnet čuva jedno putovanje'),
          el('p', { class: 'lead' }, 'Prisloni telefon uz magnet sa frižidera i vrati se na plaže, uličice i večere sa tog puta.'),
          Api.demo
            ? el('div', { class: 'landing-cta' },
                el('a', { class: 'btn primary', href: '?m=' + Api.newId() }, ic('plus'), 'Isprobaj: nov magnet'))
            : null),
        el('section', { class: 'steps' },
          steps.map((s, i) =>
            el('div', { class: 'step' },
              el('b', { class: 'n' }, String(i + 1)),
              el('div', null, el('strong', null, s[0]), el('p', null, s[1]))))),
        el('footer', { class: 'foot' },
          el('a', { href: 'privatnost.html' }, 'Privatnost'),
          ' · ',
          el('a', { href: 'stikeri.html' }, 'Pravljenje stikera')))
    );
  }

  async function loadAlbum(quiet) {
    if (!quiet) renderLoading();
    const stored = mem.get('key:' + S.id);
    let d;
    try {
      d = await Api.album(S.id, stored || S.inviteKey || '');
    } catch (e) {
      return renderMessage('Ups', 'Album trenutno ne može da se otvori', e.message,
        el('button', { class: 'btn primary', onclick: () => loadAlbum() }, 'Pokušaj ponovo'));
    }

    if (d.status === 'invalid') {
      return renderMessage('Hmm', 'Ovaj link ne vodi do albuma',
        'Možda stiker nije dobro upisan. Proveri link ili se javi onome ko ti je dao magnet.');
    }
    if (d.status === 'new') return renderSetup();

    let role = d.role || null;
    let key = role ? stored || S.inviteKey : null;
    if (stored && S.inviteKey && role !== 'owner' && stored !== S.inviteKey) {
      try {
        const r2 = await Api.role(S.id, S.inviteKey);
        if (r2) { role = r2; key = S.inviteKey; }
      } catch (_) { /* nije važno */ }
    }
    if (key) mem.set('key:' + S.id, key);
    else if (stored && !d.locked) mem.del('key:' + S.id);

    if (S.inviteKey) {
      if (role === 'guest') S.welcome = 'invited';
      else if (!role) toast('Ova pozivnica više ne važi.');
      S.inviteKey = null;
    }

    S.album = d.album;
    S.media = d.media || [];
    S.role = role;
    S.key = key;
    renderAlbum();
  }

  // --------------------------- nov magnet ---------------------------

  function renderSetup() {
    document.title = 'Nov magnet · ' + CFG.NAZIV;
    const f = {
      title: input({ maxlength: 80, placeholder: 'npr. Leto na Santoriniju' }),
      when: input({ maxlength: 40, placeholder: 'npr. jul 2024' }),
      place: input({ maxlength: 80, placeholder: 'npr. Santorini, Grčka' }),
      story: el('textarea', { class: 'input', maxlength: 1000, rows: 3, placeholder: 'Šta pamtite sa ovog puta? (nije obavezno)' }),
      pin: input({ type: 'password', maxlength: 60, autocomplete: 'new-password', placeholder: 'bar 4 znaka' }),
    };
    const err = el('p', { class: 'form-err', role: 'alert' });
    const btn = el('button', { class: 'btn primary block', type: 'submit' }, 'Napravi album');

    async function submit(e) {
      e.preventDefault();
      err.textContent = '';
      const data = {
        title: f.title.value.trim(),
        when: f.when.value.trim(),
        place: f.place.value.trim(),
        story: f.story.value.trim(),
        pin: f.pin.value,
      };
      if (!data.title) { err.textContent = 'Upiši naziv putovanja.'; f.title.focus(); return; }
      if (data.pin.length < 4) { err.textContent = 'Šifra mora imati bar 4 znaka.'; f.pin.focus(); return; }
      btn.disabled = true;
      btn.textContent = 'Pravim album…';
      try {
        await Api.create(S.id, data);
        mem.set('key:' + S.id, data.pin);
        S.welcome = 'created';
        await loadAlbum();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
        btn.textContent = 'Napravi album';
      }
    }

    app.replaceChildren(
      el('div', { class: 'screen' },
        el('div', { class: 'postcard' },
          el('div', { class: 'airmail' }),
          el('div', { class: 'body' },
            el('p', { class: 'eyebrow dark' }, '✨ Ovaj magnet je nov'),
            el('h1', null, 'Napravi album za svoje putovanje'),
            el('p', { class: 'lead' }, 'Popuni par stvari, pa dodaj slike i video. Posle toga se album otvara svakome ko prisloni telefon uz magnet.'),
            el('form', { class: 'form', onsubmit: submit, novalidate: true },
              field('Naziv putovanja', f.title),
              el('div', { class: 'row' }, field('Kada', f.when), field('Gde', f.place)),
              field('Par reči o putovanju', f.story),
              field('Šifra albuma', f.pin, 'Sa njom menjaš album i pozivaš saputnike. Zapamti je dobro.'),
              err,
              btn,
              el('p', { class: 'hint' }, 'Slike koje dodaš čuvaju se na tvom Google Drive-u. Album može da vidi svako ko skenira magnet ili ima njegov link.')))))
    );
  }

  // ------------------------------ album ------------------------------

  function coverItem() {
    const a = S.album;
    if (a.cover) {
      const c = S.media.find((m) => m.id === a.cover);
      if (c) return c;
    }
    return S.media.find((m) => m.type === 'image') || null;
  }

  function imgSrc(m, size) {
    return S.previews.get(m.id) || (size === 'full' ? m.full : m.thumb);
  }

  function renderAlbum() {
    const a = S.album;
    document.title = a.title + ' · ' + CFG.NAZIV;

    const cover = coverItem();
    const heroBg = el('div', { class: 'hero-bg' });
    if (cover) {
      const u = imgSrc(cover, 'full') || cover.thumb;
      if (u) heroBg.style.backgroundImage = 'url("' + String(u).replace(/"/g, '%22') + '")';
      applyPos(heroBg, parsePos(a.cover === cover.id ? a.coverPos : ''));
    }
    // vlasnik menja naslovnu sliku dugmetom u donjem desnom uglu banera
    const canPick = S.role === 'owner' && S.media.some((m) => m.type === 'image');
    const hero = el('header', { class: 'hero' + (cover ? '' : ' plain') + (canPick ? ' has-tools' : '') },
      heroBg,
      canPick
        ? el('button', { class: 'cover-btn', type: 'button', onclick: openCoverPicker, 'aria-label': 'Promeni naslovnu sliku' },
            ic('image', 16), el('span', { class: 'lbl' }, 'Promeni naslovnu'))
        : null,
      el('div', { class: 'hero-inner' },
        el('p', { class: 'eyebrow' }, 'Uspomene sa putovanja'),
        el('h1', null, a.title),
        el('p', { class: 'meta' },
          a.place
            ? el('a', {
                class: 'chip',
                href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.place),
                target: '_blank',
                rel: 'noopener',
              }, ic('pin', 16), a.place)
            : null,
          a.when ? el('span', { class: 'chip' }, ic('cal', 16), a.when) : null)));

    S.gridEl = el('div', { class: 'grid' });
    S.countEl = el('p', { class: 'count' });

    const main = el('main', { class: 'wrap' },
      a.story ? el('p', { class: 'story' }, a.story) : null,
      welcomeCard(),
      S.countEl,
      S.gridEl,
      el('footer', { class: 'album-foot' }, footLinks()));

    const bar = el('nav', { class: 'actionbar' },
      el('button', { class: 'btn primary', onclick: openUpload }, ic('plus'), S.role ? 'Dodaj slike' : 'Dodaj svoje slike'),
      S.role === 'owner' ? el('button', { class: 'btn', onclick: openInvite }, ic('users'), 'Pozovi') : null);

    app.replaceChildren(hero, main, bar);
    renderGrid();
  }

  // ---------------------- naslovna: izbor i položaj ----------------------
  //
  // Položaj se čuva kao "x,y,z;x,y,z" – prvo za telefon (m), pa za računar (d).
  // x i y (0–100 %) kažu koji deo slike se vidi, z je uvećanje (1–3).

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const DESKTOP = '(min-width: 768px)'; // isto kao u style.css

  function parsePos(s) {
    const parts = String(s || '').split(';');
    const one = (t) => {
      const n = String(t || '').split(',').map(Number);
      return n.length === 3 && n.every(Number.isFinite)
        ? { x: clamp(n[0], 0, 100), y: clamp(n[1], 0, 100), z: clamp(n[2], 1, 3) }
        : { x: 50, y: 50, z: 1 };
    };
    return { m: one(parts[0]), d: one(parts[1]) };
  }
  function posStr(p) {
    const one = (q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.z * 100) / 100].join(',');
    return one(p.m) + ';' + one(p.d);
  }
  /** Baner: promenljive za CSS, koji sam bira telefon ili računar. */
  function applyPos(node, p) {
    for (const k of ['m', 'd']) {
      node.style.setProperty('--x' + k, p[k].x + '%');
      node.style.setProperty('--y' + k, p[k].y + '%');
      node.style.setProperty('--z' + k, String(p[k].z));
    }
  }

  /** Izbor naslovne slike i njeno pomeranje/uvećanje, posebno za telefon i računar. */
  function openCoverPicker() {
    const images = S.media.filter((m) => m.type === 'image');
    if (!images.length) return;
    let chosen = coverItem();
    let pos = parsePos(S.album.cover === chosen.id ? S.album.coverPos : '');
    let dev = window.matchMedia(DESKTOP).matches ? 'd' : 'm';
    let nat = null; // prava veličina slike, za tačno pomeranje
    let loading = null;
    let dirty = false;

    openSheet((sh, close) => {
      sh.classList.add('wide');
      const bg = el('div', { class: 'cf-bg' });
      const frame = el('div', { class: 'cover-frame', 'aria-label': 'Pregled naslovne slike. Strelicama pomeraš sliku.' },
        bg, el('div', { class: 'cf-title' }, S.album.title));
      frame.tabIndex = 0;
      const zoom = el('input', { type: 'range', min: '1', max: '3', step: '0.01', class: 'zoom', 'aria-label': 'Uvećanje' });
      const tab = (k, icon, label) => el('button', {
        type: 'button',
        role: 'tab',
        onclick: () => { dev = k; paint(); },
      }, ic(icon, 16), label);
      const tabs = { m: tab('m', 'phone', 'Telefon'), d: tab('d', 'monitor', 'Računar') };
      const err = el('p', { class: 'form-err', role: 'alert' });
      const save = el('button', { class: 'btn primary block', type: 'button' }, 'Sačuvaj');

      function paint() {
        const q = pos[dev];
        frame.className = 'cover-frame ' + dev;
        bg.style.backgroundPosition = q.x + '% ' + q.y + '%';
        bg.style.transformOrigin = q.x + '% ' + q.y + '%';
        bg.style.transform = 'scale(' + q.z + ')';
        zoom.value = String(q.z);
        for (const k of ['m', 'd']) {
          tabs[k].classList.toggle('on', k === dev);
          tabs[k].setAttribute('aria-selected', String(k === dev));
        }
      }
      function load() {
        const url = String(imgSrc(chosen, 'full') || chosen.thumb);
        bg.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")';
        nat = null;
        const im = new Image();
        loading = im;
        im.referrerPolicy = 'no-referrer';
        im.onload = () => { if (loading === im) nat = { w: im.naturalWidth, h: im.naturalHeight }; };
        im.src = url;
      }
      function changed() {
        dirty = true;
        err.textContent = '';
        paint();
      }

      // pomeranje prevlačenjem (miš ili prst) i uvećanje sa dva prsta
      const pts = new Map();
      let start = null;
      const begin = () => {
        const q = pos[dev];
        start = { x: q.x, y: q.y, z: q.z, p: [...pts.values()].map((p) => ({ x: p.x, y: p.y })) };
      };
      frame.addEventListener('pointerdown', (e) => {
        try { frame.setPointerCapture(e.pointerId); } catch (_) { /* nije bitno */ }
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        begin();
        frame.classList.add('dragging');
      });
      frame.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId) || !start) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const now = [...pts.values()];
        const q = pos[dev];
        if (now.length >= 2 && start.p.length >= 2) {
          const d0 = Math.hypot(start.p[0].x - start.p[1].x, start.p[0].y - start.p[1].y);
          const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
          if (d0 > 10) q.z = clamp(start.z * (d1 / d0), 1, 3);
        } else if (now.length === 1 && start.p.length === 1) {
          // koliko slika "viri" van okvira – toliko piksela je ceo raspon od 0 do 100 %
          const C = frame.clientWidth;
          const H = frame.clientHeight;
          const s = nat ? Math.max(C / nat.w, H / nat.h) : 1;
          const slackX = nat ? nat.w * s * q.z - C : C * (q.z - 1);
          const slackY = nat ? nat.h * s * q.z - H : H * (q.z - 1);
          if (slackX > 1) q.x = clamp(start.x - ((now[0].x - start.p[0].x) / slackX) * 100, 0, 100);
          if (slackY > 1) q.y = clamp(start.y - ((now[0].y - start.p[0].y) / slackY) * 100, 0, 100);
        } else {
          return;
        }
        changed();
      });
      const end = (e) => {
        pts.delete(e.pointerId);
        begin();
        if (!pts.size) frame.classList.remove('dragging');
      };
      frame.addEventListener('pointerup', end);
      frame.addEventListener('pointercancel', end);
      frame.addEventListener('wheel', (e) => {
        e.preventDefault();
        const q = pos[dev];
        q.z = clamp(q.z * Math.exp(-e.deltaY * 0.0015), 1, 3);
        changed();
      }, { passive: false });
      frame.addEventListener('keydown', (e) => {
        const dir = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (!dir) return;
        e.preventDefault();
        const q = pos[dev];
        const step = e.shiftKey ? 10 : 2;
        q.x = clamp(q.x + dir[0] * step, 0, 100);
        q.y = clamp(q.y + dir[1] * step, 0, 100);
        changed();
      });
      zoom.addEventListener('input', () => {
        pos[dev].z = clamp(Number(zoom.value) || 1, 1, 3);
        changed();
      });

      const reset = el('button', { class: 'link', type: 'button' }, 'Vrati na sredinu');
      reset.addEventListener('click', () => {
        pos[dev] = { x: 50, y: 50, z: 1 };
        changed();
      });

      // druge slike iz albuma
      let grid = null;
      if (images.length > 1) {
        grid = el('div', { class: 'cover-pick' });
        const marks = new Map();
        const mark = () => marks.forEach((b, id) => {
          b.classList.toggle('on', id === chosen.id);
          b.setAttribute('aria-pressed', String(id === chosen.id));
        });
        for (const m of images) {
          const b = el('button', { type: 'button', 'aria-label': 'Izaberi ovu sliku' },
            el('img', { src: imgSrc(m, 'thumb'), alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }),
            el('span', { class: 'mark' }, ic('check', 16)));
          b.addEventListener('click', () => {
            if (chosen.id === m.id) return;
            chosen = m;
            pos = parsePos(S.album.cover === m.id ? S.album.coverPos : '');
            load();
            mark();
            changed();
            frame.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          });
          marks.set(m.id, b);
          grid.append(b);
        }
        mark();
      }

      save.addEventListener('click', async () => {
        save.disabled = true;
        err.textContent = '';
        try {
          const coverPos = posStr(pos);
          await Api.update(S.id, S.key, { cover: chosen.id, coverPos });
          S.album.cover = chosen.id;
          S.album.coverPos = coverPos;
          dirty = false;
          close();
          renderAlbum();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          toast('Naslovna slika je sačuvana');
        } catch (e) {
          err.textContent = e.message;
          save.disabled = false;
        }
      });

      sh.append(
        el('h2', null, 'Naslovna slika'),
        el('p', { class: 'lead' }, 'Prevuci sliku da je pomeriš, a uvećaj je klizačem, točkićem miša ili sa dva prsta. Za telefon i za računar podešavaš posebno.'),
        el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Za koji ekran' }, tabs.m, tabs.d),
        frame,
        el('div', { class: 'zoom-row' }, ic('image', 14), zoom, ic('image', 20)),
        el('div', { class: 'cf-actions' }, reset),
        err,
        save,
        grid ? el('h3', { class: 'cf-sub' }, 'Ili izaberi drugu sliku') : null,
        grid);
      load();
      paint();
    }, {
      canClose: () => !dirty || confirm('Izmene naslovne slike nisu sačuvane. Zatvoriti bez čuvanja?'),
    });
  }

  function welcomeCard() {
    if (S.welcome === 'created' && S.role === 'owner') {
      return el('div', { class: 'card welcome' },
        el('strong', null, 'Album je spreman 🎉'),
        el('p', null, 'Dodaj prve slike, pa pozovi saputnike da dodaju svoje.'),
        el('div', { class: 'card-actions' },
          el('button', { class: 'btn primary', onclick: openUpload }, ic('plus'), 'Dodaj slike'),
          el('button', { class: 'btn', onclick: openInvite }, ic('users'), 'Pozovi saputnike')));
    }
    if (S.welcome === 'invited' && S.role === 'guest') {
      return el('div', { class: 'card welcome' },
        el('strong', null, 'Pozivnica je prihvaćena 👋'),
        el('p', null, 'Sada možeš da dodaš svoje slike i video sa ovog putovanja. Ovaj telefon će to zapamtiti.'),
        el('div', { class: 'card-actions' },
          el('button', { class: 'btn primary', onclick: openUpload }, ic('plus'), 'Dodaj svoje slike')));
    }
    return null;
  }

  function footLinks() {
    const out = [];
    if (S.role === 'owner') out.push(el('button', { class: 'link', onclick: openEdit }, ic('edit', 16), 'Uredi album'));
    if (S.role) {
      out.push(el('button', { class: 'link', onclick: forgetDevice }, ic('logout', 16), 'Odjavi se sa ovog uređaja'));
    } else {
      out.push(el('button', { class: 'link', onclick: () => openKeyPrompt() }, ic('key', 16), 'Imam šifru albuma'));
    }
    return out;
  }

  function renderGrid() {
    if (!S.gridEl) return;
    const imgs = S.media.filter((m) => m.type === 'image').length;
    const vids = S.media.length - imgs;
    const parts = [];
    if (imgs) parts.push(imgs + ' ' + plural(imgs, 'slika', 'slike', 'slika'));
    if (vids) parts.push(vids + ' ' + plural(vids, 'video', 'videa', 'videa'));
    S.countEl.textContent = parts.join(' · ');

    if (!S.media.length) {
      S.gridEl.className = '';
      S.gridEl.replaceChildren(
        el('div', { class: 'empty' }, ic('camera', 30), el('p', null, 'Album čeka prve uspomene.')));
      return;
    }
    S.gridEl.className = 'grid';
    S.gridEl.replaceChildren(...S.media.map(tile));
  }

  function tile(m, i) {
    const b = el('button', {
      class: 'tile',
      'aria-label': (m.type === 'video' ? 'Video ' : 'Slika ') + (i + 1),
      onclick: () => openLightbox(i),
    });
    const local = S.previews.get(m.id);
    if (m.type === 'video' && !m.thumb && m.src) {
      b.append(el('video', { src: m.src + '#t=0.1', muted: true, playsinline: true, preload: 'metadata' }));
    } else if (local || m.thumb) {
      const img = el('img', { src: local || m.thumb, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => { b.classList.add('noimg'); img.remove(); }, { once: true });
      b.append(img);
    } else {
      b.classList.add('noimg');
    }
    if (m.type === 'video') b.append(el('span', { class: 'play' }, ic('play', 18)));
    return b;
  }

  // ---------------------------- pregled slike ----------------------------

  function openLightbox(start) {
    let i = start;
    const stage = el('div', { class: 'lb-stage' });
    const counter = el('span', { class: 'lb-count' });
    const caption = el('div', { class: 'lb-cap' });
    const tools = el('div', { class: 'lb-tools' });
    const prev = el('button', { class: 'lb-nav lb-prev', 'aria-label': 'Prethodna', onclick: () => go(-1) }, ic('left', 26));
    const next = el('button', { class: 'lb-nav lb-next', 'aria-label': 'Sledeća', onclick: () => go(1) }, ic('right', 26));
    const lb = el('div', { class: 'lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pregled' },
      el('div', { class: 'lb-top' },
        counter,
        el('button', { class: 'ghost round', 'aria-label': 'Zatvori', onclick: close }, ic('x'))),
      el('div', { class: 'lb-mid' }, stage, prev, next),
      el('div', { class: 'lb-bottom' }, caption, tools));

    function show() {
      const m = S.media[i];
      if (!m) return close();
      counter.textContent = i + 1 + ' / ' + S.media.length;
      let node;
      if (m.type === 'image') {
        node = el('img', { src: imgSrc(m, 'full'), alt: '', referrerpolicy: 'no-referrer' });
      } else if (m.embed) {
        node = el('iframe', { src: m.embed, allow: 'autoplay; fullscreen', allowfullscreen: true, title: 'Video', referrerpolicy: 'no-referrer' });
      } else {
        node = el('video', { src: m.src, controls: true, autoplay: true, playsinline: true });
      }
      stage.replaceChildren(node);
      caption.replaceChildren(
        m.by ? el('span', { class: 'by' }, ic('camera', 15), m.by) : null,
        m.t ? el('span', { class: 'when' }, fmtDate(m.t)) : null);
      tools.replaceChildren();
      if (m.download) {
        tools.append(el('a', {
          class: 'ghost',
          href: m.download,
          target: '_blank',
          rel: 'noopener',
          download: m.name || 'uspomena',
          'aria-label': 'Preuzmi',
        }, ic('download', 16), el('span', { class: 'lbl' }, 'Preuzmi')));
      }
      if (S.role === 'owner') {
        if (m.type === 'image' && S.album.cover !== m.id) {
          tools.append(el('button', { class: 'ghost', onclick: () => setCover(m), 'aria-label': 'Naslovna' }, ic('star', 16), el('span', { class: 'lbl' }, 'Naslovna')));
        }
        tools.append(el('button', { class: 'ghost', onclick: () => removeItem(m), 'aria-label': 'Ukloni' }, ic('trash', 16), el('span', { class: 'lbl' }, 'Ukloni')));
      }
      prev.hidden = next.hidden = S.media.length < 2;
    }
    function go(d) {
      if (S.media.length < 2) return;
      i = (i + d + S.media.length) % S.media.length;
      show();
    }
    function close() {
      lb.remove();
      document.removeEventListener('keydown', onKey);
      unlockScroll();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    }
    let sx = null;
    let sy = null;
    stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    });

    async function setCover(m) {
      try {
        await Api.update(S.id, S.key, { cover: m.id });
        S.album.cover = m.id;
        S.album.coverPos = ''; // nova slika kreće od sredine
        toast('Postavljeno kao naslovna slika');
        renderAlbum();
        show();
      } catch (e) {
        toast(e.message);
      }
    }
    async function removeItem(m) {
      const what = m.type === 'video' ? 'ovaj video' : 'ovu sliku';
      if (!confirm('Ukloniti ' + what + ' iz albuma?\nFajl ostaje na Google Drive-u onoga ko ga je dodao.')) return;
      try {
        await Api.remove(S.id, S.key, m.id);
        S.media = S.media.filter((x) => x.id !== m.id);
        if (S.album.cover === m.id) {
          S.album.cover = '';
          S.album.coverPos = '';
        }
        renderAlbum();
        toast('Uklonjeno iz albuma');
        if (!S.media.length) return close();
        i = Math.min(i, S.media.length - 1);
        show();
      } catch (e) {
        toast(e.message);
      }
    }

    document.body.append(lb);
    lockScroll();
    document.addEventListener('keydown', onKey);
    show();
  }

  // ------------------------------ dodavanje ------------------------------

  function kindOf(file) {
    const t = Api.mimeOf(file);
    if (t.startsWith('image/')) return 'image';
    if (t.startsWith('video/')) return 'video';
    return null;
  }

  /** Smanjuje sliku na najviše 2560 px (manje mesta, brže slanje). */
  async function shrinkImage(file) {
    if (/gif|svg/.test(file.type)) return file;
    const MAX = 2560;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return file;
      const s = Math.min(1, MAX / Math.max(w, h));
      if (s === 1 && file.type === 'image/jpeg' && file.size < 1.5e6) return file;
      const c = document.createElement('canvas');
      c.width = Math.round(w * s);
      c.height = Math.round(h * s);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
      if (!blob || blob.size >= file.size) return file;
      const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
    } catch (_) {
      return file; // npr. HEIC na Androidu – šalje se original
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function openUpload() {
    if (!S.role) return openKeyPrompt(openUpload);
    let busy = false;
    let cancelled = false;
    let added = 0;

    const G = Api.google;
    G.prepare().catch(() => {}); // učitaj Google prijavu unapred, da prozor za prijavu ne bude blokiran

    openSheet((sh, close) => {
      const body = el('div');
      const list = el('ul', { class: 'queue' });
      const done = el('button', { class: 'btn block', type: 'button', hidden: true, onclick: () => close() }, 'Gotovo');
      let name = null;

      // Korak 1: prijava Google nalogom (slike idu na Drive onoga ko ih dodaje)
      function renderSignIn(message) {
        const err = el('p', { class: 'form-err', role: 'alert' }, message || '');
        const btn = el('button', { class: 'btn google block', type: 'button' }, googleLogo(), 'Prijavi se sa Google-om');
        btn.addEventListener('click', () => {
          err.textContent = '';
          btn.disabled = true;
          G.signIn(false).then(render).catch((e) => {
            err.textContent = e.message;
            btn.disabled = false;
          });
        });
        body.replaceChildren(el('div', { class: 'gbox' },
          el('p', null, 'Slike i video se čuvaju na ', el('b', null, 'tvom Google Drive-u'), ', pa ne troše tuđi prostor i uvek ostaju tvoji.'),
          btn,
          err,
          el('small', null,
            'Sajt vidi samo fajlove koje sam napravi, ne ostatak tvog Drive-a. Nemaš Google nalog? ',
            el('a', { href: 'https://accounts.google.com/signup', target: '_blank', rel: 'noopener' }, 'Napravi ga besplatno'),
            '.')));
      }

      // Korak 2: izbor slika
      function render() {
        if (busy) return;
        const u = G.user;
        if (!u) return renderSignIn();
        if (!name) name = input({ maxlength: 40, placeholder: 'npr. Ana', value: mem.get('ime') || u.given || '', autocomplete: 'given-name' });
        const fileIn = el('input', { type: 'file', accept: 'image/*,video/*', multiple: true, class: 'sr-only' });
        const picker = el('label', { class: 'picker' },
          fileIn,
          ic('camera', 30),
          el('strong', null, 'Izaberi slike i video'),
          el('small', null, 'Možeš da izabereš više odjednom'));
        const change = el('button', { class: 'link', type: 'button' }, 'Promeni');
        change.addEventListener('click', () => { G.signIn(true).then(render).catch((e) => toast(e.message)); });

        fileIn.addEventListener('change', async () => {
          const files = Array.from(fileIn.files || []);
          fileIn.value = '';
          if (!files.length || busy) return;
          if (!G.user) return renderSignIn('Prijava je istekla. Prijavi se ponovo.');
          const by = name.value.trim();
          mem.set('ime', by);
          busy = true;
          S.uploading = true;
          done.hidden = true;
          picker.classList.add('compact');
          const rows = files.map(queueRow);
          list.append(...rows.map((r) => r.li));
          let expired = false;
          for (const r of rows) {
            if (cancelled) break;
            if (expired) {
              r.li.classList.add('err');
              r.st.textContent = '!';
              r.msg.textContent = 'Nije poslato – prijavi se ponovo i izaberi ga opet.';
              continue;
            }
            await uploadOne(r, by);
            if (r.code === 'AUTH_EXPIRED') expired = true;
          }
          busy = false;
          S.uploading = false;
          const ok = rows.filter((r) => r.ok).length;
          added += ok;
          done.hidden = false;
          done.textContent = ok ? 'Gotovo' : 'Zatvori';
          if (ok) toast('Dodato: ' + ok + ' ' + plural(ok, 'stavka', 'stavke', 'stavki'));
          if (expired) renderSignIn('Prijava na Google je istekla. Prijavi se ponovo, pa izaberi preostale fajlove.');
        });

        body.replaceChildren(
          el('div', { class: 'account' },
            el('span', { class: 'avatar', 'aria-hidden': 'true' }, (u.given || u.name || u.email || '?').charAt(0).toUpperCase()),
            el('div', { class: 'acc-txt' }, el('small', null, 'Čuva se na Google Drive-u naloga'), el('strong', null, u.email || u.name || 'Google nalog')),
            change),
          field('Tvoje ime', name, 'Prikazuje se uz slike koje dodaš.'),
          picker);
      }

      sh.append(
        el('h2', null, 'Dodaj uspomene'),
        body,
        list,
        done,
        el('p', { class: 'hint' }, 'Slike se automatski smanjuju da zauzimaju manje mesta. Video može da ima najviše ' + CFG.MAX_VIDEO_MB + ' MB.'));
      render();
    }, {
      canClose: () => {
        if (!busy) return true;
        if (!confirm('Slanje je u toku. Da prekinem posle trenutnog fajla?')) return false;
        cancelled = true;
        return true;
      },
      onClose: () => {
        // osveži naslovnu sliku i skloni poruku dobrodošlice kad stignu prve slike
        if (added) {
          S.welcome = null;
          renderAlbum();
        }
      },
    });
  }

  function googleLogo() {
    const s = document.createElement('span');
    s.className = 'ic';
    s.innerHTML = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      '</svg>';
    return s;
  }

  function queueRow(file) {
    const th = el('div', { class: 'th' });
    if (kindOf(file) === 'image') {
      const u = URL.createObjectURL(file);
      th.style.backgroundImage = 'url("' + u + '")';
    } else {
      th.append(ic('play', 18));
    }
    const bar = el('i');
    const st = el('span', { class: 'st' }, 'Čeka');
    const msg = el('div', { class: 'qmsg' });
    const li = el('li', { class: 'q' },
      th,
      el('div', { class: 'qmid' }, el('div', { class: 'name' }, file.name), el('div', { class: 'bar' }, bar), msg),
      st);
    return { file, li, bar, st, msg, ok: false };
  }

  async function uploadOne(r, by) {
    let shown = 0;
    let target = 0.05;
    const paint = () => { r.bar.style.width = Math.round(shown * 100) + '%'; };
    const timer = setInterval(() => {
      shown += (target - shown) * 0.08;
      paint();
    }, 200);
    try {
      const kind = kindOf(r.file);
      if (!kind) throw new Error('Ovo nije slika ni video.');
      if (kind === 'video' && r.file.size > CFG.MAX_VIDEO_MB * 1048576) {
        throw new Error('Video je veći od ' + CFG.MAX_VIDEO_MB + ' MB. Skrati ga ili ga snimi u manjoj rezoluciji.');
      }
      r.li.classList.add('active');
      r.st.textContent = 'Priprema';
      const file = kind === 'image' ? await shrinkImage(r.file) : r.file;
      r.st.textContent = 'Šalje se';
      const media = await Api.upload(S.id, S.key, file, by, (doneFrac, nextFrac) => {
        shown = Math.max(shown, doneFrac);
        target = Math.max(target, Math.min(0.97, nextFrac * 0.97));
        paint();
      }, S.album.title);
      clearInterval(timer);
      shown = 1;
      paint();
      r.st.textContent = '✓';
      r.li.classList.add('done');
      r.ok = true;
      if (kind === 'image') S.previews.set(media.id, URL.createObjectURL(file));
      S.media.push(media);
      renderGrid();
    } catch (e) {
      clearInterval(timer);
      r.code = e.code;
      r.li.classList.add('err');
      r.st.textContent = '!';
      r.msg.textContent = e.message;
    }
  }

  // ----------------------------- pozivnica -----------------------------

  function openInvite() {
    openSheet((sh) => {
      const box = el('div', { class: 'center-sm' }, el('div', { class: 'spinner' }));
      sh.append(
        el('h2', null, 'Pozovi saputnike'),
        el('p', { class: 'lead' }, 'Pošalji im ovaj link na Viber, WhatsApp ili porukom. Ko ga otvori, može da doda svoje slike i video, bez šifre. Slike se čuvaju na Google Drive-u onoga ko ih dodaje, pa ne troše tvoj prostor.'),
        box);
      Api.invite(S.id, S.key).then((gk) => {
        const link = baseUrl() + '?m=' + encodeURIComponent(S.id) + '&k=' + encodeURIComponent(gk);
        const text = 'Dodaj svoje slike sa putovanja „' + S.album.title + '“:';
        box.replaceWith(el('div', null,
          el('input', { class: 'input mono', readonly: true, value: link, onclick: (e) => e.target.select() }),
          el('div', { class: 'sheet-actions' },
            navigator.share
              ? el('button', {
                  class: 'btn primary',
                  onclick: () => navigator.share({ title: S.album.title, text, url: link }).catch(() => {}),
                }, ic('share'), 'Pošalji')
              : null,
            el('button', { class: 'btn' + (navigator.share ? '' : ' primary'), onclick: () => copy(link) }, ic('copy'), 'Kopiraj link')),
          el('p', { class: 'hint' }, 'Šalji ga samo saputnicima: ko ima ovaj link, može da dodaje slike. Album gleda svako ko skenira magnet.')));
      }).catch((e) => {
        box.replaceWith(el('p', { class: 'form-err' }, e.message));
      });
    });
  }

  // ------------------------------- šifra -------------------------------

  function openKeyPrompt(then) {
    openSheet((sh, close) => {
      const pin = input({ type: 'password', placeholder: 'Šifra albuma', autocomplete: 'current-password' });
      const err = el('p', { class: 'form-err', role: 'alert' });
      const btn = el('button', { class: 'btn primary block', type: 'submit' }, 'Nastavi');
      sh.append(
        el('h2', null, 'Ko dodaje slike?'),
        el('p', { class: 'lead' }, 'Slike dodaju vlasnik albuma i saputnici sa pozivnicom. Ako imaš link-pozivnicu, samo ga otvori. Ako je album tvoj, unesi šifru:'),
        el('form', {
          onsubmit: async (e) => {
            e.preventDefault();
            const key = pin.value;
            if (!key) return;
            btn.disabled = true;
            err.textContent = '';
            try {
              const role = await Api.role(S.id, key);
              if (!role) throw new Error('Pogrešna šifra.');
              mem.set('key:' + S.id, key);
              S.key = key;
              S.role = role;
              close(true);
              renderAlbum();
              toast('Ovaj uređaj sada pamti šifru');
              if (then) then();
            } catch (ex) {
              err.textContent = ex.message;
              btn.disabled = false;
            }
          },
        }, field('Šifra', pin), err, btn));
    });
  }

  function forgetDevice() {
    mem.del('key:' + S.id);
    S.key = null;
    S.role = null;
    S.welcome = null;
    renderAlbum();
    toast('Odjavljeno sa ovog uređaja. Album možeš i dalje da gledaš.');
  }

  // ------------------------------ uređivanje ------------------------------

  function openEdit() {
    const a = S.album;
    openSheet((sh, close) => {
      const f = {
        title: input({ maxlength: 80, value: a.title }),
        when: input({ maxlength: 40, value: a.when || '' }),
        place: input({ maxlength: 80, value: a.place || '' }),
        story: el('textarea', { class: 'input', maxlength: 1000, rows: 4 }),
      };
      f.story.value = a.story || '';
      const err = el('p', { class: 'form-err', role: 'alert' });
      const btn = el('button', { class: 'btn primary block', type: 'submit' }, 'Sačuvaj');
      sh.append(
        el('h2', null, 'Uredi album'),
        el('form', {
          onsubmit: async (e) => {
            e.preventDefault();
            const data = { title: f.title.value.trim(), when: f.when.value.trim(), place: f.place.value.trim(), story: f.story.value.trim() };
            if (!data.title) { err.textContent = 'Naziv ne može biti prazan.'; return; }
            btn.disabled = true;
            try {
              await Api.update(S.id, S.key, data);
              Object.assign(S.album, data);
              close(true);
              renderAlbum();
              toast('Sačuvano');
            } catch (ex) {
              err.textContent = ex.message;
              btn.disabled = false;
            }
          },
        },
        field('Naziv putovanja', f.title),
        el('div', { class: 'row' }, field('Kada', f.when), field('Gde', f.place)),
        field('Par reči o putovanju', f.story),
        err,
        btn),
        el('p', { class: 'hint' }, 'Naslovnu sliku biraš tako što otvoriš sliku i pritisneš „Naslovna”.'));
    });
  }

  main();
})();
