/*
 * Uspomene – razgovor sa serverom i sa Google Drive-om.
 *
 * Slike i video se šalju DIREKTNO na Google Drive onoga ko ih dodaje
 * (prijavi se svojim Google nalogom). Google skripta vodi samo spisak albuma.
 * Bez API_URL u config.js sve radi u DEMO režimu, u ovom pregledaču.
 */
(function () {
  'use strict';

  const cfg = window.USPOMENE_CONFIG || {};
  const API_URL = String(cfg.API_URL || '').trim();
  const DEMO = !API_URL;

  const ALFABET = 'abcdefghijkmnpqrstuvwxyz23456789';
  const ID_RE = /^[a-z2-9]{12}$/;
  const GAPI = 'https://www.googleapis.com';
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const CHUNK = 8 * 1024 * 1024; // deo velikog fajla (mora biti deljiv sa 256 KB)

  class ApiError extends Error {
    constructor(message, code) {
      super(message);
      this.code = code || 'ERR';
    }
  }

  function randomString(n) {
    const bytes = crypto.getRandomValues(new Uint8Array(n));
    let s = '';
    for (const b of bytes) s += ALFABET[b % ALFABET.length];
    return s;
  }

  const EXT = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
    mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', '3gp': 'video/3gpp',
    webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
  };
  function guessMime(name) {
    const m = /\.([a-z0-9]+)$/i.exec(name || '');
    return (m && EXT[m[1].toLowerCase()]) || '';
  }
  function mimeOf(file) {
    return (file.type || guessMime(file.name) || '').toLowerCase();
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* privatni režim */ } },
  };
  const session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (_) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* privatni režim */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (_) { /* privatni režim */ } },
  };

  // ------------------------------------------------------------------
  // Spisak albuma: Google Apps Script
  // ------------------------------------------------------------------

  async function post(action, payload) {
    let res;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        // text/plain da pregledač ne bi slao dodatni CORS upit koji Apps Script ne podržava
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action }, payload)),
        redirect: 'follow',
      });
    } catch (_) {
      throw new ApiError('Nema veze sa serverom. Proveri internet i pokušaj ponovo.', 'NETWORK');
    }
    let data;
    try {
      data = await res.json();
    } catch (_) {
      throw new ApiError('Server nije vratio ispravan odgovor. Pokušaj ponovo malo kasnije.', 'BAD_RESPONSE');
    }
    if (data && data.error) throw new ApiError(data.error, data.code);
    return data;
  }

  function driveItem(m) {
    const id = encodeURIComponent(m.id);
    const thumb = 'https://drive.google.com/thumbnail?id=' + id;
    return Object.assign({}, m, {
      thumb: thumb + '&sz=w640',
      full: thumb + '&sz=w2400',
      embed: m.type === 'video' ? 'https://drive.google.com/file/d/' + id + '/preview' : null,
      src: null,
      download: 'https://drive.google.com/uc?export=download&id=' + id,
    });
  }

  // ------------------------------------------------------------------
  // Prijava Google nalogom (Google Identity Services)
  // ------------------------------------------------------------------

  const GoogleAuth = (() => {
    const KEY = 'uspomene:google';
    let st = session.get(KEY) || { token: null, expires: 0, user: null };
    let client = null;
    let loading = null;
    let pending = null;

    function clear() {
      st = { token: null, expires: 0, user: null };
      session.del(KEY);
    }
    function hasGis() {
      return !!(window.google && window.google.accounts && window.google.accounts.oauth2);
    }
    function loadScript() {
      if (hasGis()) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = resolve;
        s.onerror = () => reject(new ApiError('Google prijava ne može da se učita. Proveri internet.', 'GIS'));
        document.head.append(s);
      });
    }
    /** Učitava Google prijavu unapred, da bi klik na dugme odmah otvorio prozor. */
    function prepare() {
      if (!cfg.GOOGLE_CLIENT_ID) {
        return Promise.reject(new ApiError('Nedostaje GOOGLE_CLIENT_ID u config.js (pogledaj uputstvo).', 'SETUP'));
      }
      if (client) return Promise.resolve();
      if (!loading) {
        loading = loadScript()
          .then(() => {
            client = window.google.accounts.oauth2.initTokenClient({
              client_id: cfg.GOOGLE_CLIENT_ID,
              scope: DRIVE_SCOPE + ' openid email profile',
              callback: (r) => {
                const p = pending;
                pending = null;
                if (!p) return;
                if (r && r.error) p.reject(new ApiError('Prijava nije uspela. Pokušaj ponovo.', 'AUTH'));
                else p.resolve(r);
              },
              error_callback: (e) => {
                const p = pending;
                pending = null;
                if (!p) return;
                p.reject(new ApiError(
                  e && e.type === 'popup_closed'
                    ? 'Prijava je prekinuta.'
                    : 'Prozor za prijavu se nije otvorio. Dozvoli iskačuće prozore za ovaj sajt i pokušaj ponovo.',
                  'AUTH'));
              },
            });
          })
          .catch((e) => {
            loading = null;
            throw e;
          });
      }
      return loading;
    }
    /** Pozivati direktno iz klika, inače pregledač blokira prozor za prijavu. */
    function signIn(switchAccount) {
      if (!client) return prepare().then(() => signIn(switchAccount));
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        client.requestAccessToken({ prompt: switchAccount ? 'select_account' : '' });
      }).then(async (r) => {
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
          throw new ApiError('Bez dozvole za Google Drive slike ne mogu da se sačuvaju. Pokušaj ponovo i ostavi štikliranu dozvolu za Drive.', 'SCOPE');
        }
        st = { token: r.access_token, expires: Date.now() + (Number(r.expires_in) || 3600) * 1000, user: null };
        let info = {};
        try {
          info = await gjson('/oauth2/v3/userinfo');
        } catch (_) { /* ime nije obavezno */ }
        st.user = { email: info.email || '', name: info.name || '', given: info.given_name || '' };
        session.set(KEY, st);
        return st.user;
      });
    }
    return {
      prepare,
      signIn,
      clear,
      get user() { return st.token && st.expires > Date.now() + 60000 ? st.user : null; },
      get token() { return st.token && st.expires > Date.now() + 15000 ? st.token : null; },
    };
  })();

  // ------------------------------------------------------------------
  // Google Drive onoga ko dodaje slike
  // ------------------------------------------------------------------

  function driveError(d, status) {
    const e = d && d.error;
    const reason = e && e.errors && e.errors[0] && e.errors[0].reason;
    if (reason === 'storageQuotaExceeded' || reason === 'quotaExceeded') {
      return 'Tvoj Google Drive je pun. Oslobodi malo prostora pa pokušaj ponovo.';
    }
    if (status === 403) return 'Google Drive nije dozvolio ovu radnju (' + (reason || status) + ').';
    return 'Google Drive greška (' + status + '). Pokušaj ponovo.';
  }

  async function gfetch(path, opts) {
    opts = opts || {};
    const t = GoogleAuth.token;
    if (!t) throw new ApiError('Prijava na Google je istekla. Prijavi se ponovo.', 'AUTH_EXPIRED');
    let res;
    try {
      res = await fetch(GAPI + path, Object.assign({}, opts, {
        headers: Object.assign({ Authorization: 'Bearer ' + t }, opts.headers || {}),
      }));
    } catch (_) {
      throw new ApiError('Nema veze sa Google Drive-om. Proveri internet.', 'NETWORK');
    }
    if (res.status === 401) {
      GoogleAuth.clear();
      throw new ApiError('Prijava na Google je istekla. Prijavi se ponovo.', 'AUTH_EXPIRED');
    }
    return res;
  }

  async function gjson(path, opts) {
    const res = await gfetch(path, opts);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(driveError(d, res.status), 'DRIVE');
    return d;
  }

  /** Folder "Uspomene sa putovanja / <album>" na Drive-u prijavljenog korisnika. */
  async function ensureFolder(albumId, title) {
    const user = GoogleAuth.user || {};
    const cacheKey = 'uspomene:folder:' + (user.email || '?') + ':' + albumId;
    const cached = store.get(cacheKey);
    if (cached) {
      try {
        const f = await gjson('/drive/v3/files/' + encodeURIComponent(cached) + '?fields=id,trashed');
        if (!f.trashed) return cached;
      } catch (e) {
        if (e.code === 'AUTH_EXPIRED' || e.code === 'NETWORK') throw e;
      }
    }
    async function find(prop, val) {
      const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='" + prop + "' and value='" + val + "' }";
      const d = await gjson('/drive/v3/files?spaces=drive&pageSize=1&fields=files(id)&q=' + encodeURIComponent(q));
      return d.files && d.files[0] ? d.files[0].id : null;
    }
    async function create(name, parent, appProperties) {
      const body = { name, mimeType: 'application/vnd.google-apps.folder', appProperties };
      if (parent) body.parents = [parent];
      const d = await gjson('/drive/v3/files?fields=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body),
      });
      return d.id;
    }
    let id = await find('uspomeneAlbum', albumId);
    if (!id) {
      const root = (await find('uspomeneRoot', '1')) || (await create('Uspomene sa putovanja', null, { uspomeneRoot: '1' }));
      id = await create(title || 'Album', root, { uspomeneAlbum: albumId });
    }
    store.set(cacheKey, id);
    return id;
  }

  function putChunk(url, blob, start, total, onLoaded) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Range', blob.size ? 'bytes ' + start + '-' + (start + blob.size - 1) + '/' + total : 'bytes */' + total);
      if (onLoaded) xhr.upload.onprogress = (e) => { if (e.lengthComputable) onLoaded(e.loaded); };
      xhr.onload = () => resolve(xhr);
      xhr.onerror = () => reject(new ApiError('Veza je prekinuta.', 'NETWORK'));
      xhr.send(blob.size ? blob : null);
    });
  }

  /** "Nastavljivo" slanje u delovima: ako veza pukne, nastavlja gde je stalo. */
  async function uploadToDrive(file, mime, folderId, albumId, by, onFraction) {
    const meta = { name: file.name, mimeType: mime, parents: [folderId], appProperties: { uspomeneAlbum: albumId } };
    if (by) meta.description = 'Dodato u album: ' + by;
    const res = await gfetch('/upload/drive/v3/files?uploadType=resumable&fields=id,mimeType', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mime,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify(meta),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new ApiError(driveError(d, res.status), 'DRIVE');
    }
    const url = res.headers.get('Location');
    if (!url) throw new ApiError('Google Drive nije otvorio slanje. Pokušaj ponovo.', 'DRIVE');

    const total = file.size;
    let offset = 0;
    let errors = 0;
    for (;;) {
      const end = Math.min(offset + CHUNK, total);
      let xhr;
      let asked = false;
      try {
        const from = offset;
        xhr = await putChunk(url, file.slice(offset, end), offset, total, (n) => onFraction((from + n) / total));
      } catch (e) {
        if (++errors > 5) throw new ApiError('Veza sa Google Drive-om stalno puca. Pokušaj ponovo kasnije.', 'NETWORK');
        await wait(1500 * errors);
        try {
          xhr = await putChunk(url, new Blob([]), 0, total); // pitaj Drive dokle je stiglo
          asked = true;
        } catch (_) {
          continue;
        }
      }
      if (xhr.status === 200 || xhr.status === 201) {
        onFraction(1);
        return JSON.parse(xhr.responseText);
      }
      if (xhr.status === 308) {
        const range = xhr.getResponseHeader('Range'); // npr. "bytes=0-8388607"
        offset = range ? Number(range.split('-')[1]) + 1 : asked ? 0 : end;
        continue;
      }
      if (xhr.status >= 500 && ++errors <= 5) {
        await wait(1500 * errors);
        continue;
      }
      if (xhr.status === 404 || xhr.status === 410) throw new ApiError('Slanje je isteklo. Pokušaj ponovo.', 'DRIVE');
      let d = {};
      try { d = JSON.parse(xhr.responseText); } catch (_) { /* nije JSON */ }
      throw new ApiError(driveError(d, xhr.status), 'DRIVE');
    }
  }

  /** "Svako ko ima link može da gleda" – inače saputnici ne bi videli sliku. */
  async function makePublic(fileId) {
    try {
      await gjson('/drive/v3/files/' + encodeURIComponent(fileId) + '/permissions?fields=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      });
    } catch (e) {
      if (e.code === 'DRIVE') {
        throw new ApiError('Ovaj Google nalog ne dozvoljava deljenje (verovatno je poslovni ili školski). Probaj sa ličnim Gmail nalogom.', 'SHARE');
      }
      throw e;
    }
  }

  const Real = {
    demo: false,
    google: GoogleAuth,
    async album(id, key) {
      const d = await post('album', { id, key: key || '' });
      if (d.media) d.media = d.media.map(driveItem);
      return d;
    },
    async role(id, key) {
      return (await post('role', { id, key })).role;
    },
    create(id, fields) {
      return post('create', Object.assign({ id }, fields));
    },
    update(id, key, fields) {
      return post('update', Object.assign({ id, key }, fields));
    },
    async invite(id, key) {
      return (await post('invite', { id, key })).guestKey;
    },
    remove(id, key, fileId) {
      return post('remove', { id, key, fileId });
    },
    /** Šalje fajl na Drive prijavljenog korisnika i upisuje ga u album. */
    async upload(id, key, file, by, onProgress, title) {
      if (!GoogleAuth.user) throw new ApiError('Prvo se prijavi Google nalogom.', 'AUTH_EXPIRED');
      const mime = mimeOf(file);
      if (!/^(image|video)\//.test(mime)) throw new ApiError('Mogu se dodati samo slike i video snimci.', 'TYPE');
      const p = (f) => onProgress && onProgress(f, f);
      p(0);
      const folderId = await ensureFolder(id, title);
      const f = await uploadToDrive(file, mime, folderId, id, by, (x) => p(x * 0.96));
      await makePublic(f.id);
      let d;
      for (let i = 0; ; i++) {
        try {
          d = await post('addMedia', { id, key, fileId: f.id, mime: f.mimeType || mime, by });
          break;
        } catch (e) {
          if (i >= 2 || e.code !== 'NETWORK') throw e;
          await wait(1500 * (i + 1));
        }
      }
      p(1);
      return driveItem(d.media);
    },
    async generate(password, count) {
      return (await post('generate', { password, count })).ids;
    },
  };

  // ------------------------------------------------------------------
  // DEMO: sve ostaje u ovom pregledaču (IndexedDB), prijava je odglumljena
  // ------------------------------------------------------------------

  const DemoAuth = (() => {
    const KEY = 'uspomene:google-demo';
    let user = session.get(KEY);
    return {
      prepare: () => Promise.resolve(),
      async signIn() {
        await wait(400);
        user = { email: 'demo.nalog@gmail.com', name: 'Demo Korisnik', given: 'Demo' };
        session.set(KEY, user);
        return user;
      },
      clear() {
        user = null;
        session.del(KEY);
      },
      get user() { return user; },
    };
  })();

  const Demo = (() => {
    let dbp = null;
    function db() {
      if (!dbp) {
        dbp = new Promise((resolve, reject) => {
          const r = indexedDB.open('uspomene-demo', 1);
          r.onupgradeneeded = () => {
            const d = r.result;
            d.createObjectStore('albums', { keyPath: 'id' });
            d.createObjectStore('media', { keyPath: 'id' }).createIndex('album', 'album');
          };
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      }
      return dbp;
    }
    function req(storeName, mode, fn) {
      return db().then(
        (d) =>
          new Promise((resolve, reject) => {
            const t = d.transaction(storeName, mode);
            const r = fn(t.objectStore(storeName));
            t.oncomplete = () => resolve(r ? r.result : undefined);
            t.onerror = () => reject(t.error);
            t.onabort = () => reject(t.error);
          })
      );
    }
    const getA = (id) => req('albums', 'readonly', (s) => s.get(id));
    const putA = (a) => req('albums', 'readwrite', (s) => s.put(a));
    const mediaOf = (id) => req('media', 'readonly', (s) => s.index('album').getAll(id));

    const urls = new Map();
    function item(rec) {
      if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.blob));
      const u = urls.get(rec.id);
      return {
        id: rec.id, type: rec.type, by: rec.by, t: rec.t,
        thumb: rec.type === 'image' ? u : null,
        full: u,
        src: rec.type === 'video' ? u : null,
        embed: null,
        download: u,
        name: rec.name,
      };
    }
    function pub(a) {
      return { id: a.id, title: a.title, when: a.when, place: a.place, story: a.story, cover: a.cover, coverPos: a.coverPos || '', created: a.created };
    }
    function roleOf(a, key) {
      if (!key) return null;
      if (key === a.pin) return 'owner';
      if (key === a.guestKey) return 'guest';
      return null;
    }
    async function need(id, key, level) {
      const a = await getA(id);
      if (!a) throw new ApiError('Album nije pronađen.', 'NOT_FOUND');
      const r = roleOf(a, key);
      if (!r || (level === 'owner' && r !== 'owner')) {
        throw new ApiError(
          level === 'owner' ? 'Za ovo je potrebna šifra vlasnika albuma.' : 'Pogrešna šifra ili pozivnica.',
          'KEY'
        );
      }
      return a;
    }

    return {
      demo: true,
      google: DemoAuth,
      async album(id, key) {
        await wait(250);
        if (!ID_RE.test(id)) return { status: 'invalid' };
        const a = await getA(id);
        if (!a) return { status: 'new' };
        const recs = (await mediaOf(id)).sort((x, y) => x.t - y.t);
        return { status: 'ok', role: roleOf(a, key), locked: false, album: pub(a), media: recs.map(item) };
      },
      async role(id, key) {
        await wait(150);
        const a = await getA(id);
        if (!a) throw new ApiError('Album nije pronađen.', 'NOT_FOUND');
        return roleOf(a, key);
      },
      async create(id, f) {
        await wait(400);
        if (!ID_RE.test(id)) throw new ApiError('Ovaj link nije ispravan.', 'INVALID');
        if (await getA(id)) throw new ApiError('Ovaj magnet je već zauzet. Osveži stranicu.', 'EXISTS');
        if (!f.title) throw new ApiError('Upiši naziv putovanja.', 'FIELD');
        if (!f.pin || f.pin.length < 4) throw new ApiError('Šifra mora imati bar 4 znaka.', 'FIELD');
        await putA({
          id, title: f.title, when: f.when || '', place: f.place || '', story: f.story || '',
          pin: f.pin, guestKey: randomString(16), cover: '', created: new Date().toISOString(),
        });
        return { ok: true };
      },
      async update(id, key, f) {
        await wait(250);
        const a = await need(id, key, 'owner');
        // kao na serveru: nova naslovna bez položaja → sredina
        if (f.cover !== undefined && f.cover !== a.cover && f.coverPos === undefined) a.coverPos = '';
        for (const k of ['title', 'when', 'place', 'story', 'cover', 'coverPos']) if (f[k] !== undefined) a[k] = f[k];
        if (!a.title) throw new ApiError('Naziv putovanja ne može biti prazan.', 'FIELD');
        await putA(a);
        return { ok: true };
      },
      async invite(id, key) {
        await wait(200);
        return (await need(id, key, 'owner')).guestKey;
      },
      async remove(id, key, fileId) {
        await wait(250);
        const a = await need(id, key, 'owner');
        await req('media', 'readwrite', (s) => s.delete(fileId));
        if (a.cover === fileId) {
          a.cover = '';
          a.coverPos = '';
          await putA(a);
        }
        const u = urls.get(fileId);
        if (u) {
          URL.revokeObjectURL(u);
          urls.delete(fileId);
        }
        return { ok: true };
      },
      async upload(id, key, file, by, onProgress) {
        if (!DemoAuth.user) throw new ApiError('Prvo se prijavi Google nalogom.', 'AUTH_EXPIRED');
        await need(id, key, 'guest');
        const mime = mimeOf(file);
        const type = mime.startsWith('video/') ? 'video' : mime.startsWith('image/') ? 'image' : null;
        if (!type) throw new ApiError('Mogu se dodati samo slike i video snimci.', 'TYPE');
        const steps = Math.max(2, Math.min(10, Math.ceil(file.size / 1048576)));
        for (let i = 0; i < steps; i++) {
          onProgress && onProgress(i / steps, (i + 1) / steps);
          await wait(150);
        }
        const rec = { id: randomString(16), album: id, type, by: by || '', t: Date.now(), name: file.name, blob: file };
        await req('media', 'readwrite', (s) => s.put(rec));
        onProgress && onProgress(1, 1);
        return item(rec);
      },
      async generate(_password, count) {
        await wait(200);
        const n = Math.max(1, Math.min(100, Math.floor(Number(count) || 1)));
        return Array.from({ length: n }, () => randomString(12));
      },
    };
  })();

  window.Api = Object.assign(DEMO ? Demo : Real, {
    ApiError,
    guessMime,
    mimeOf,
    isId: (id) => ID_RE.test(id),
    newId: () => randomString(12),
  });
})();
