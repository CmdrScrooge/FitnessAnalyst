"use strict";
/* Automatische Sicherung in ein PRIVATES GitHub-Repository (GitHub Contents API).
   - Zugang: Fine-grained Token, nur fuer dieses eine Repository, Berechtigung "Contents: Read and write".
   - Repository und Token liegen nur lokal in IndexedDB, sie sind nicht Teil der Sicherungsdatei.
   - Vor jedem Hochladen wird geprueft, dass das Repository wirklich privat ist.
   - Ein fremder/neuerer Stand wird nie ueberschrieben (Vergleich der Datei-Version "sha"). */
const GH = (() => {
  const API = "https://api.github.com", FILE = "fitness-sicherung.json";
  let store = null;          // { get(k), set(k,v) } wird von app.js gesetzt

  const fail = (msg, kind) => Object.assign(new Error(msg), { kind });
  function parseRepo(s) {
    const m = /^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec((s || "").trim());
    return m ? `${m[1]}/${m[2]}` : null;
  }
  function toB64(text) {
    const u = new TextEncoder().encode(text); let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function call(cfg, path, opt = {}) {
    let r;
    try {
      r = await fetch(`${API}/repos/${cfg.repo}${path}`, { method: opt.method || "GET", cache: "no-store", body: opt.body,
        headers: { Authorization: "Bearer " + cfg.token, Accept: opt.accept || "application/vnd.github+json" } });
    } catch (_) { throw fail("Keine Verbindung zu GitHub.", "offline"); }
    if (r.status === 401) throw fail("Zugriffsschlüssel ungültig oder abgelaufen.", "auth");
    if (r.status === 403 || r.status === 429) throw fail("GitHub verweigert den Zugriff. Der Schlüssel braucht „Contents: Read and write“.", "auth");
    return r;
  }
  async function checkPrivate(cfg) {
    const r = await call(cfg, "");
    if (r.status === 404) throw fail("Repository nicht gefunden oder der Schlüssel hat keinen Zugriff darauf.", "auth");
    if (!r.ok) throw fail("GitHub-Fehler " + r.status, "error");
    if ((await r.json()).private !== true) throw fail("Dieses Repository ist öffentlich. Aus Datenschutzgründen wird nur in private Repositorys gesichert.", "public");
  }
  async function remoteSha(cfg) {
    const r = await call(cfg, "/contents/");
    if (r.status === 404) return null;                 // leeres Repository
    if (!r.ok) throw fail("GitHub-Fehler " + r.status, "error");
    const l = await r.json(); return (Array.isArray(l) && l.find((f) => f.name === FILE)?.sha) || null;
  }
  async function config() {
    const c = await store.get("gh_cfg"); if (!c) throw fail("Noch nicht eingerichtet.", "auth"); return c;
  }

  return {
    FILE, parseRepo,
    init(s) { store = s; },
    async repo() { return (await store.get("gh_cfg"))?.repo || ""; },

    /** Prueft Zugang und Privatheit; speichert erst danach. Leerer Token = vorhandenen behalten. */
    async connect(repoText, token) {
      const repo = parseRepo(repoText); if (!repo) throw fail("Repository bitte als „benutzername/repository“ eintragen.", "input");
      const old = await store.get("gh_cfg"); const cfg = { repo, token: (token || "").trim() || old?.token || "" };
      if (!cfg.token) throw fail("Bitte den Zugriffsschlüssel eintragen.", "input");
      await checkPrivate(cfg);
      if (old?.repo !== repo) await store.set("gh_sha", null);
      await store.set("gh_cfg", cfg); return repo;
    },
    async disconnect() { await store.set("gh_cfg", null); await store.set("gh_sha", null); },

    async upload(obj) {
      const cfg = await config(); await checkPrivate(cfg);
      const sha = await remoteSha(cfg), known = (await store.get("gh_sha")) || null;
      const conflict = () => fail("Auf GitHub liegt ein Stand, den dieses Gerät nicht kennt. Bitte zuerst „Aus GitHub laden“.", "conflict");
      if (sha && sha !== known) throw conflict();
      const body = { message: `Sicherung ${obj.exported.slice(0, 10)} (${obj.sessions.length} Einheiten)`, content: toB64(JSON.stringify(obj)) };
      if (sha) body.sha = sha;
      const r = await call(cfg, "/contents/" + FILE, { method: "PUT", body: JSON.stringify(body) });
      if (r.status === 409 || r.status === 422) throw conflict();
      if (r.status === 404) throw fail("Der Schlüssel darf nicht schreiben („Contents: Read and write“ fehlt).", "auth");
      if (!r.ok) throw fail("GitHub-Fehler " + r.status, "error");
      await store.set("gh_sha", (await r.json()).content.sha);
    },

    /** Liefert { data, sha }. Nach erfolgreichem Zusammenfuehren accept(sha) aufrufen. */
    async download() {
      const cfg = await config(); const sha = await remoteSha(cfg);
      if (!sha) throw fail("In diesem Repository liegt noch keine Sicherung.", "empty");
      const r = await call(cfg, "/contents/" + FILE, { accept: "application/vnd.github.raw+json" });
      if (!r.ok) throw fail("GitHub-Fehler " + r.status, "error");
      return { data: JSON.parse(await r.text()), sha };
    },
    accept: (sha) => store.set("gh_sha", sha),
  };
})();
