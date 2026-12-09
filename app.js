"use strict";
/* Fitness Tracker (PWA). Daten liegen lokal in IndexedDB; Startdaten aus data/seed.json. */

// Versionen: bei jeder veroeffentlichten Aenderung hochzaehlen, zusammen mit CACHE in sw.js (0.11 = fitness-v11).
// Die erste fertige Fassung wird 1.0.
const VERSION = "0.12";
const CHANGES = [
  ["0.12", "09.12.2026", "Übersicht nach „Fertig“, alle Einheiten unter „Zuletzt“, Historie als Sätze × Wdh × Gewicht mit Bewertungsfilter, Bestwerte und Kurven aus echten Gewichten statt 1RM, Seilzug in 2,5-kg-Schritten, Rückenstreckung (Hyperextensions)"],
  ["0.11", "09.12.2026", "Übungen klappen ein, letzte drei Male je Übung, Standard-Volumen pro Einheit, neue Übungen Dragon Flag und Hyperextensions, Versionsanzeige"],
  ["0.10", "08.12.2026", "Bewertungszeichen schlicht und einfarbig: Bizeps, schwitzendes Gesicht, Kreuz"],
  ["0.9", "08.12.2026", "Erster Entwurf neuer Bewertungszeichen"],
  ["0.8", "08.12.2026", "Designs „Ruhig“ und „Farbflächen“, Menü Einstellungen, Menü-Icons, Schrift Barlow"],
  ["0.7", "08.12.2026", "Gerätenamen aus der FitX-Liste übernommen"],
  ["0.6", "08.12.2026", "Automatische Sicherung in ein privates GitHub-Repository"],
  ["0.5", "07.12.2026", "Figuren-Icons, Fenster mittig, „fällig“ entfernt, Löschen nur mit Bestätigung"],
  ["0.4", "07.12.2026", "Korrekturen an der neuen Übungsauswahl"],
  ["0.3", "07.12.2026", "Übungsauswahl über Muskelgruppen und Kacheln, Info-Seite je Übung, mehr Farbe"],
  ["0.2", "06.12.2026", "Start ohne mitgelieferte Historie, Sicherung einspielen"],
  ["0.1", "06.12.2026", "Erste Fassung: Training erfassen, Verlauf mit Kurven, Daten exportieren"],
];

// ------------------------------------------------------------------ Hilfen
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fmt = (x, nd = 1) => (x == null || isNaN(x)) ? "–" : Number(x).toLocaleString("de-DE", { maximumFractionDigits: nd });
const dDE = (iso) => { const [y, m, d] = iso.split("-"); return `${d}.${m}.${y}`; };
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const uid = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const MG = { brust: "Brust", ruecken: "Rücken", schulter: "Schulter", bizeps: "Bizeps", trizeps: "Trizeps", quadrizeps: "Quadrizeps",
  beinbeuger: "Beinbeuger", gesaess: "Gesäß", adduktoren: "Adduktoren", abduktoren: "Abduktoren", waden: "Waden", bauch: "Bauch",
  unterer_ruecken: "Unterer Rücken", unbekannt: "Unbekannt" };
const GROUPS = [
  { n: "Arme", c: "#E4572E" }, { n: "Schultern", c: "#F3A712" }, { n: "Brust", c: "#C0392B" },
  { n: "Rücken", c: "#2E86AB" }, { n: "Bauch", c: "#8E44AD" }, { n: "Po", c: "#E056A0" },
  { n: "Beine", c: "#27AE60" }, { n: "Alle", c: "#0072B2" },
];
const groupIcon = (n, size = 44) => PIC.svg(PIC.groupKey(n), size);
const GROUP_OF_MUSCLE = { bizeps: "Arme", trizeps: "Arme", schulter: "Schultern", brust: "Brust", ruecken: "Rücken", unterer_ruecken: "Rücken",
  bauch: "Bauch", gesaess: "Po", quadrizeps: "Beine", beinbeuger: "Beine", adduktoren: "Beine", abduktoren: "Beine", waden: "Beine" };
const gColor = (n) => (GROUPS.find((g) => g.n === n) || GROUPS[7]).c;
const RATING = { clean: ["sauber", "ok"], limit: ["Limit", "lim"], failed: ["nicht geschafft", "bad"] };
const sym = (k, size = 20) => `<span class="rt">${PIC.svg(k, size)}</span>`;
const STARDOT = `<span class="rt max">${PIC.svg("star", 17)}</span>`, DIA = '<span class="dia">◆</span>';
const rateIcon = (q, size = 24, label = false) => RATING[q] ? `<span class="rt ${RATING[q][1]}"${label ? ` role="img" aria-label="${RATING[q][0]}" title="${RATING[q][0]}"` : ""}>${PIC.svg("r" + q, size)}</span>` : "";

// ------------------------------------------------------------------ IndexedDB
let db;
function openDb() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open("fitness", 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore("sessions", { keyPath: "id" }); rq.result.createObjectStore("meta"); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const out = fn(t.objectStore(store));
  t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error);
});
const dbAll = () => tx("sessions", "readonly", (s) => s.getAll());
const dbPut = (x) => tx("sessions", "readwrite", (s) => s.put(x));
const dbDel = (id) => tx("sessions", "readwrite", (s) => s.delete(id));
const metaGet = (k) => tx("meta", "readonly", (s) => s.get(k));
const metaSet = (k, v) => tx("meta", "readwrite", (s) => s.put(v, k));

// ------------------------------------------------------------------ Zustand
const S = { tab: "train", hist: "sessions", ex: {}, info: {}, custom: [], sessions: [], draft: null, detail: null, pick: null,
  gh: { repo: "", last: null, msg: "" } };

// Gruppen, Icons, Sortierung der Uebungen
function groupsOf(code) {
  const inf = S.info[code];
  if (inf && inf.g) return inf.g;
  const g = GROUP_OF_MUSCLE[S.ex[code]?.muscle]; return g ? [g] : [];
}
const iconOf = (code, size = 44) => PIC.svg(PIC.keyOf(code), size);
function catOf(x) {
  if (x.brand === "bodyweight") return 4;
  if (x.brand === "cable" || /^S1/.test(x.code)) return 2;
  if (x.brand === "hammer_strength") return 1;
  if (x.brand === "free_weight" || x.brand === "other") return 3;
  return 0;
}
function sortEx(a, b) {
  const ca = catOf(a), cb = catOf(b); if (ca !== cb) return ca - cb;
  if (ca === 0) {
    const ma = /^(\d+)(.*)$/.exec(a.code), mb = /^(\d+)(.*)$/.exec(b.code);
    if (ma && mb) return (+ma[1] - +mb[1]) || ma[2].localeCompare(mb[2]);
  }
  return a.name.localeCompare(b.name, "de");
}
function exStats(code) {
  const dates = new Set(); for (const s of S.sessions) if (s.entries.some((e) => e.c === code)) dates.add(s.date);
  const ds = [...dates].sort(); const t = today();
  const last = ds.length ? ds[ds.length - 1] : null;
  const since = last ? daysBetween(last, t) : null;
  return { n: ds.length, last, since };
}
// Kurzform einer Uebungszeile, einheitlich Saetze x Wiederholungen x Gewicht (siehe volShort)
const volLine = (e) => volShort(e);
const shortDate = (iso) => { const [y, m, d] = iso.split("-"); return `${d}.${m}.${y.slice(2)}`; };

const exList = () => Object.values(S.ex);
const exName = (c) => S.ex[c]?.name ?? c;
const serie = (e) => `${e.c}|${e.v || ""}|${e.b ?? ""}`;

function mainW(e) { const s = e.s.find((x) => !x.d && x.w != null); return s ? s.w : null; }
function topSet(e) {
  const ws = e.s.filter((x) => x.w != null && !x.d);
  if (!ws.length) return null;
  return ws.reduce((a, b) => (b.w > a.w || (b.w === a.w && (b.r || 0) > (a.r || 0)) ? b : a));
}
function e1rm(e) {
  if (e.q === "failed" || e.t || S.ex[e.c]?.load === "bodyweight") return null;
  const t = topSet(e); if (!t || !t.r) return null;
  return t.w * (1 + Math.min(t.r, 12) / 30);
}
function exHistory(code, excludeId) {
  const out = [];
  for (const s of S.sessions) { if (s.id === excludeId) continue; for (const e of s.entries) if (e.c === code) out.push({ date: s.date, e }); }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
function suggest(code, v, b, excludeId) {
  const h = exHistory(code, excludeId).filter((x) => (x.e.v || "") === (v || "") && (x.e.b ?? null) === (b ?? null));
  const hh = h.length ? h : exHistory(code, excludeId);
  if (!hh.length) return null;
  const step = S.ex[code]?.step || 2.5;
  const last = hh[0].e, prev = hh[1]?.e;
  const w = mainW(last);
  if (w == null) return { last: hh[0], w: null, text: "" };
  if (code === "19") return { last: hh[0], w, text: "Gewicht entlastet: weniger = schwerer" };
  let nw = w, text = "gleiches Gewicht";
  if (last.q === "failed") {
    if (prev && prev.q === "failed") { nw = Math.max(0, w - step); text = "zwei Misserfolge in Folge → senken"; }
    else text = "zuletzt nicht geschafft → erneut versuchen";
  } else if (last.q === "limit") text = "zuletzt am Limit → Wiederholungen/Technik festigen";
  else if (last.q === "clean") {
    if (prev && prev.q === "clean" && mainW(prev) === w) { nw = w + step; text = "zweimal sauber → steigern"; }
    else text = "einmal sauber → bestätigen, dann steigern";
  }
  return { last: hh[0], w: nw, text };
}

// ------------------------------------------------------------------ Speichern
let saveTimer = null, changeNo = 0;   // changeNo: erkennt Aenderungen waehrend einer laufenden Sicherung
function persistDraft() {
  S.draft.mod = Date.now();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushDraft, 250);
}
async function flushDraft() {   // ausstehende Aenderung sofort schreiben
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = null;
  const d = S.draft; if (!d) return;
  const i = S.sessions.findIndex((s) => s.id === d.id);
  if (i < 0) S.sessions.push(d); else S.sessions[i] = d;
  changeNo++; await dbPut(d); await metaSet("gh_pending", true);
  $("#status").textContent = "gespeichert";
}

// ------------------------------------------------------------------ Rendering
function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const m = $("#main");
  if (S.tab === "train") { $("#title").textContent = S.draft ? `Training ${dDE(S.draft.date)}${S.review ? " ✓" : ""}` : "Training"; m.innerHTML = S.draft ? viewDraft() : viewStart(); }
  else if (S.tab === "hist") { $("#title").textContent = "Verlauf"; m.innerHTML = S.detail ? viewExDetail(S.detail) : viewHist(); if (S.detail) drawChart(S.detail); }
  else if (S.tab === "settings") { $("#title").textContent = "Einstellungen"; m.innerHTML = viewSettings(); }
  else { $("#title").textContent = "Daten"; m.innerHTML = viewData(); }
}

function viewStart() {
  const recent = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return `${S.sessions.length ? "" : '<div class="card hint">Noch keine Historie auf diesem Gerät. Unter „Daten“ → „Sicherung einspielen“ kannst du <b>app_sicherung.json</b> laden.</div>'}
    <div class="card"><h2>Neues Training</h2>
    <label class="mut">Datum</label><input type="date" id="newDate" value="${newDate || today()}">
    <h3>Koffein (mg)</h3><div class="row" id="newCaf">${[0, 200, 300, 400].map((v) => `<button class="chip ${v === newCaf ? "on" : ""}" data-act="newcaf" data-v="${v}">${v}</button>`).join("")}</div>
    <h3>Standard-Volumen (Sätze × Wiederholungen)</h3>${volUi(newVol, "nvol")}
    <p class="mut" style="margin:4px 0 0">Vorschlag für jede Übung dieser Einheit, lässt sich je Übung ändern.</p>
    <h3>&nbsp;</h3><button class="b pri" data-act="start" style="width:100%">Training starten</button></div>
    ${recent.length ? `<div class="card"><h2>Zuletzt</h2><div class="list">${recent.map(sessionRow).join("")}</div>
      ${S.sessions.length > 3 ? `<button class="more" data-act="allsessions">mehr … (alle ${S.sessions.length} Einheiten)</button>` : ""}</div>` : ""}`;
}
function openAllSessions() {
  const l = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date));
  openSheet(`<div class="row sp"><h2 style="margin:0">Alle Einheiten</h2><button class="chip" data-act="close">✕</button></div>
    <p class="mut">${l.length} Einheiten, neueste zuerst</p><div class="card list">${l.map(sessionRow).join("")}</div>`);
}
let newCaf = 0, newVol = { n: 3, r: 10 }, newDate = "";   // Eingaben der Startseite bis "Training starten"
const DEF_VOL = { n: 3, r: 10 };
const volOf = (s) => s?.vol || DEF_VOL;
// Stepper fuer Saetze x Wiederholungen; act = nvol (Startseite) oder dvol (laufende Einheit)
function volUi(v, act) {
  const st = (k, min, max) => `<div class="stp"><button class="chip" data-act="${act}" data-k="${k}" data-d="-1" ${v[k] <= min ? "disabled" : ""} aria-label="weniger">−</button>
    <b>${v[k]}</b><button class="chip" data-act="${act}" data-k="${k}" data-d="1" ${v[k] >= max ? "disabled" : ""} aria-label="mehr">+</button></div>`;
  return `<div class="row vol">${st("n", 1, 10)}<span class="x">×</span>${st("r", 1, 50)}</div>`;
}

function sessionRow(s) {
  const names = s.entries.map((e) => exName(e.c)).slice(0, 4).join(", ") + (s.entries.length > 4 ? " …" : "");
  return `<div class="it" data-act="open" data-id="${s.id}"><div><b>${dDE(s.date)}</b> <span class="tag">${s.entries.length} Üb.</span>
    <div class="mut">${esc(names)}</div></div><span>›</span></div>`;
}

// Laufende Einheit: Kopf und abgeschlossene Uebungen als einklappbare Streifen, die aktuelle Uebung offen.
// Offen-Zustand liegt nur im Speicher (_open), nicht in den gesicherten Daten.
function viewDraft() {
  const d = S.draft, v = volOf(d);
  const head = S.headOpen || !d.entries.length
    ? `<div class="card">${d.entries.length ? `<button class="fold" data-act="head" aria-expanded="true"><span>Einheit</span><span class="chev">▴</span></button>` : ""}
    <div class="row sp"><div class="row"><input type="date" id="dDate" value="${d.date}" style="width:auto"></div>
    <label class="row"><input type="checkbox" id="dHeat" ${d.heat ? "checked" : ""}> ${sym("heat")} heiß</label></div>
    <h3>Koffein (mg)</h3><div class="row">${[0, 200, 300, 400].map((x) => `<button class="chip ${d.caf === x ? "on" : ""}" data-act="caf" data-v="${x}">${x}</button>`).join("")}</div>
    <h3>Standard-Volumen (Sätze × Wiederholungen)</h3>${volUi(v, "dvol")}
    <h3>Notiz zur Einheit</h3><input id="dNote" value="${esc(d.note)}" placeholder="z. B. Hungerast, Erkältung, wenig Schlaf"></div>`
    : `<button class="strip head" data-act="head" aria-expanded="false"><span class="st-n">${dDE(d.date)}</span>
       <span class="st-v">${v.n}×${v.r} · Koffein ${d.caf} mg${d.heat ? " · " + sym("heat", 18) : ""}${d.note ? " · " + esc(d.note) : ""}</span><span class="chev">▾</span></button>`;
  const list = d.entries.map((e, i) => (e._open ? viewEntry(e, i) : entryStrip(e, i))).join("");
  // nach "Fertig": Uebersicht der Einheit, alles zugeklappt; Antippen eines Streifens bearbeitet weiter
  if (S.review) return `<div class="hint">Training gespeichert. Tippe auf eine Übung, um sie noch zu ändern.</div>${head}${list}
    <button class="b pri" data-act="newtrain" style="width:100%;margin:2px 0 10px">Neues Training</button>`;
  return `${head}
    ${list}
    <button class="b pri" data-act="pick" style="width:100%;margin:2px 0 10px">+ Übung hinzufügen</button>
    <div class="row"><button class="b" data-act="finish" style="flex:1">Fertig</button>
    <button class="b red" data-act="delsession">Einheit löschen</button></div>`;
}
// Kurzzeile wie in den Notizen: Saetze x Wiederholungen x Gewicht
function volShort(e) {
  const w = e.s.filter((x) => !x.d), t = topSet(e), drops = e.s.length - w.length;
  const rr = [...new Set(w.map((x) => x.r))]; const r = rr.length === 1 ? (rr[0] ?? "?") : w.map((x) => x.r ?? "?").join("/");
  const kg = t ? `${fmt(t.w, 2)} kg` : (S.ex[e.c]?.load === "bodyweight" ? "Körpergew." : "– kg");
  return `${w.length}×${r} × ${kg}${drops ? ` +${drops} Drop` : ""}`;
}
function entryStrip(e, i) {
  const ex = S.ex[e.c] || { name: e.c };
  return `<button class="strip" data-act="toggle" data-i="${i}" aria-expanded="false" style="--c:${gColor(groupsOf(e.c)[0] || "Alle")}">
    <span class="eicon">${iconOf(e.c, 30)}</span><span class="st-n">${esc(ex.name)}${e.v ? ` <span class="tag">${esc(e.v)}</span>` : ""}${e.b ? ` <span class="tag">▪${e.b}</span>` : ""}</span>
    <span class="st-v">${esc(volShort(e))}</span><span class="st-q">${rateIcon(e.q, 22, true)}</span><span class="chev">▾</span></button>`;
}
// letzte Male einer Uebung als Tabelle
const histRows = (l) => l.length ? `<table class="hist">${l.map((h) => `<tr><td>${dDE(h.date)}</td><td>${esc(volShort(h.e))}${h.e.v ? ` <span class="tag">${esc(h.e.v)}</span>` : ""}${h.e.b != null ? ` <span class="tag">▪${h.e.b}</span>` : ""}</td><td>${rateIcon(h.e.q, 22, true)}</td></tr>`).join("")}</table>`
  : '<p class="mut" style="margin:6px 0">Keine Einheit mit dieser Bewertung.</p>';
// Filter der Historie nach Bewertung (S.hf); gilt fuer "Letzte Male", die ganze Liste und die Info-Seite
const hfOk = (h) => !S.hf || h.e.q === S.hf;
const hfBar = () => `<div class="row hf"><span class="mut">Nur:</span>${Object.entries(RATING).map(([k, [t, c]]) => `<button class="chip ${c} ${S.hf === k ? "on" : ""}" data-act="hf" data-v="${k}" aria-pressed="${S.hf === k}" aria-label="nur ${t}" title="nur ${t}">${rateIcon(k, 20)}</button>`).join("")}</div>`;
function openHistList(code) {
  const all = exHistory(code, S.draft?.id), l = all.filter(hfOk);
  S.sheet = { kind: "hist", code };
  openSheet(`<div class="row sp"><h2 style="margin:0">${esc(exName(code))}</h2><button class="chip" data-act="close">✕</button></div>
    <p class="mut">${S.hf ? `${l.length} von ${all.length}` : all.length} Einheiten, neueste zuerst</p>${hfBar()}<div class="card" style="margin-top:8px">${histRows(l)}</div>`);
}
// schwerste Einheit mit Bewertung q (Gewicht, bei Gleichstand mehr Wiederholungen)
function bestWith(hl, q) {
  let b = null;
  for (const h of hl) if (h.e.q === q) { const t = topSet(h.e); if (t && (!b || t.w > b.t.w || (t.w === b.t.w && (t.r || 0) > (b.t.r || 0)))) b = { h, t }; }
  return b;
}

function viewEntry(e, i) {
  const ex = S.ex[e.c] || { name: e.c, load: "stack", step: 2.5 };
  const hl = exHistory(e.c, S.draft.id);
  const sg = e._sg;
  const fl = hl.filter(hfOk);
  // Bestwerte aus echten Einheiten (sauber / Limit) statt geschaetztem 1RM; nicht bei Koerpergewicht/entlasteter Maschine
  const bw = ex.load === "bodyweight", bc = bw ? null : bestWith(hl, "clean"), bl = bw ? null : bestWith(hl, "limit");
  const cw = mainW(e), rec = bc && cw != null && cw > bc.t.w && e.q !== "failed";
  const bestTxt = (b, k) => b ? `<div>Bestwert ${rateIcon(k, 18)} ${RATING[k][0]}: <b>${esc(volShort(b.h.e))}</b> (${dDE(b.h.date)})</div>` : "";
  return `<div class="card ecard" data-i="${i}" style="--c:${gColor(groupsOf(e.c)[0] || "Alle")}">
   <div class="row sp" style="flex-wrap:nowrap"><button class="fold" data-act="toggle" data-i="${i}" aria-expanded="true"><span class="eicon">${iconOf(e.c, 40)}</span><h2 style="margin:0">${esc(ex.name)} ${ex.unnamed ? '<span class="tag">Name offen</span>' : ""}</h2><span class="chev">▴</span></button>
   <div class="row" style="flex-wrap:nowrap"><button class="inf2" data-act="infoex" data-c="${e.c}" aria-label="Info">i</button><button class="chip" data-act="delentry" data-i="${i}" aria-label="entfernen">✕</button></div></div>
   <div class="mut">${e.c}${e.v ? " · " + e.v : ""}${ex.step ? " · Stufe " + fmt(ex.step) + " kg" : ""}</div>
   ${hl.length ? `<div class="hint"><div class="row sp"><b>Letzte Male</b>${hfBar()}</div>${histRows(fl.slice(0, 3))}
     ${fl.length > 3 ? `<button class="more" data-act="histlist" data-c="${e.c}">mehr … (${fl.length - 3} weitere)</button>` : ""}
     ${sg && sg.text ? `<div style="margin-top:6px"><b>Vorschlag:</b> ${sg.w != null ? fmt(sg.w) + " kg " : ""}(${esc(sg.text)})</div>` : ""}</div>` : '<div class="hint">Noch nie gemacht.</div>'}
   <div class="row" style="justify-content:center;margin:6px 0"><button class="chip" data-act="wminus" data-i="${i}">−</button>
     <input class="big" inputmode="decimal" data-f="mainw" data-i="${i}" value="${mainW(e) ?? ""}" placeholder="kg">
     <button class="chip" data-act="wplus" data-i="${i}">+</button></div>
   ${e.s.map((s, j) => `<div class="set"><span class="lbl">${s.d ? "Drop" : j + 1}</span>
     <input class="n" inputmode="decimal" data-f="sw" data-i="${i}" data-j="${j}" value="${s.w ?? ""}" placeholder="kg">
     <span>×</span><input class="n" inputmode="numeric" data-f="sr" data-i="${i}" data-j="${j}" value="${s.r ?? ""}" placeholder="Wdh">
     <button class="chip" data-act="delset" data-i="${i}" data-j="${j}">−</button></div>`).join("")}
   <div class="row"><button class="chip" data-act="addset" data-i="${i}">+ Satz</button><button class="chip" data-act="adddrop" data-i="${i}">+ Dropsatz</button></div>
   <h3>Bewertung</h3><div class="row">${Object.entries(RATING).map(([k, [t, c]]) => `<button class="chip ${c} ${e.q === k ? "on" : ""}" data-act="rate" data-i="${i}" data-v="${k}" aria-pressed="${e.q === k}">${rateIcon(k)} ${t}</button>`).join("")}</div>
   ${bc || bl ? `<div class="mut best">${bestTxt(bc, "clean")}${bestTxt(bl, "limit")}${rec ? `<div class="rec">${sym("trophy")} neuer Rekord: ${fmt(cw)} kg</div>` : ""}</div>` : ""}
   <details ${e.b != null || e.h || e.x || e.u || e.t || e.v ? "open" : ""}><summary class="mut" style="margin-top:8px">Details (Band, Variante, Schmerz, Notiz)</summary>
     <h3>Terraband (Anzahl ▪)</h3><div class="row">${[null, 1, 2, 3, 4, 5].map((v) => `<button class="chip ${((e.b ?? null) === v) ? "on" : ""}" data-act="band" data-i="${i}" data-v="${v ?? ""}">${v ?? "kein"}</button>`).join("")}</div>
     ${e.c === "07" ? variantUi(e, i) : ""}
     <div class="row" style="margin-top:8px"><label class="row"><input type="checkbox" data-f="u" data-i="${i}" ${e.u ? "checked" : ""}> einzeln (einbeinig/einarmig)</label>
     <label class="row"><input type="checkbox" data-f="t" data-i="${i}" ${e.t ? "checked" : ""}> 1RM-Test</label>
     <label class="row"><input type="checkbox" data-f="h" data-i="${i}" ${e.h ? "checked" : ""}> ${sym("medic")} Schmerz/Beschwerde</label></div>
     <input data-f="x" data-i="${i}" value="${esc(e.x)}" placeholder="Notiz / Beschwerde (Text)" style="margin-top:8px">
   </details></div>`;
}
function variantUi(e, i) {
  const m = /^([emw]?)([tmh]?)(\d?)$/.exec(e.v || "") || ["", "", "", ""];
  const sel = (part, opts, cur) => `<select data-f="vp" data-i="${i}" data-p="${part}"><option value="">–</option>${opts.map(([v, t]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  return `<h3>Beinpresse: Fußstellung</h3><div class="row" style="flex-wrap:nowrap">
    ${sel("w", [["e", "eng"], ["m", "mittel"], ["w", "weit"]], m[1])}
    ${sel("d", [["t", "tief"], ["m", "mittel"], ["h", "hoch"]], m[2])}
    ${sel("p", [...Array(10).keys()].map((n) => [String(n), "Pos. " + n]), m[3])}</div>`;
}

// Verlauf
function viewHist() {
  const tabs = `<div class="row" style="margin-bottom:10px"><button class="chip ${S.hist === "sessions" ? "on" : ""}" data-act="histtab" data-v="sessions">Einheiten</button>
    <button class="chip ${S.hist === "ex" ? "on" : ""}" data-act="histtab" data-v="ex">Übungen &amp; Kurven</button></div>`;
  if (S.hist === "sessions") {
    const l = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date));
    return tabs + `<div class="card list">${l.slice(0, 120).map(sessionRow).join("") || '<span class="mut">Noch keine Einheiten.</span>'}</div>`;
  }
  const cnt = {}; for (const s of S.sessions) for (const e of s.entries) cnt[e.c] = (cnt[e.c] || 0) + 1;
  const l = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
  return tabs + `<div class="card list">${l.map((c) => `<div class="it" data-act="exdetail" data-c="${c}"><div><b>${esc(exName(c))}</b>
    <div class="mut">${c} · ${MG[S.ex[c]?.muscle] || ""}</div></div><span class="tag">${cnt[c]}×</span></div>`).join("")}</div>`;
}
// Kurvenpunkte: schwerstes Gewicht je sauber geschaffter Einheit (kein geschaetztes 1RM)
function exSeries(code) {
  const pts = [];
  if (S.ex[code]?.load === "bodyweight") return pts;
  for (const s of S.sessions) for (const e of s.entries) if (e.c === code && e.q === "clean") { const t = topSet(e); if (t && t.w > 0) pts.push({ date: s.date, v: t.w, e }); }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}
const setsReps = (e) => volShort(e).split(" × ")[0];
const CURVE_TXT = `Punkte: schwerstes Gewicht je sauberer Einheit · Linie: Mittel über 5 Einheiten · ${STARDOT} Maximum · ${DIA} beste letzte 6 Monate`;
function viewExDetail(code) {
  const pts = exSeries(code);
  const mx = pts.length ? pts.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const cut = new Date(); cut.setMonth(cut.getMonth() - 6); const cutIso = cut.toISOString().slice(0, 10);
  const rec = pts.filter((p) => p.date >= cutIso); const rm = rec.length ? rec.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const t = (p) => setsReps(p.e);
  return `<button class="b" data-act="back">‹ Zurück</button><div class="card" style="margin-top:10px"><h2>${esc(exName(code))}</h2>
    <canvas id="chart"></canvas>
    <div class="mut">${CURVE_TXT}</div>
    ${mx ? `<p>${STARDOT} <b>Maximum:</b> ${fmt(mx.v)} kg (${dDE(mx.date)}; ${t(mx)})<br>
    ${rm ? `${DIA} <b>Beste letzte 6 Monate:</b> ${fmt(rm.v)} kg (${dDE(rm.date)}; ${t(rm)}) = ${fmt(rm.v / mx.v * 100, 0)} % des Maximums` : `${DIA} In den letzten 6 Monaten keine saubere Einheit.`}</p>` : '<p class="mut">Noch keine auswertbaren Daten.</p>'}</div>`;
}
function drawChart(code, id = "chart") {
  const cv = document.getElementById(id); if (!cv) return;
  const pts = exSeries(code); const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement); const col = (n) => css.getPropertyValue(n).trim();
  g.fillStyle = col("--mut"); g.font = "12px Barlow, system-ui"; g.textAlign = "center";
  if (pts.length < 2) { g.fillText("Zu wenig Daten", W / 2, H / 2); return; }
  const t0 = +new Date(pts[0].date), t1 = Math.max(+new Date(pts[pts.length - 1].date), t0 + 864e5);
  const vs = pts.map((p) => p.v); const lo = Math.min(...vs) * 0.9, hi = Math.max(...vs) * 1.08;
  const L = 38, R = 8, T = 10, B = 22;
  const X = (d) => L + (+new Date(d) - t0) / (t1 - t0) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  g.strokeStyle = col("--line"); g.textAlign = "right";
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4, y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(Math.round(v), L - 4, y + 4); }
  g.textAlign = "center";
  for (let y = new Date(t0).getFullYear() + 1; y <= new Date(t1).getFullYear(); y++) { const x = X(`${y}-01-01`); g.fillText(y, x, H - 6); g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke(); }
  const cut = new Date(); cut.setMonth(cut.getMonth() - 6); const cutIso = cut.toISOString().slice(0, 10);
  g.fillStyle = "rgba(0,114,178,.10)"; const xc = Math.max(L, X(cutIso)); g.fillRect(xc, T, W - R - xc, H - T - B);
  const cc = { clean: col("--ok"), limit: col("--lim"), failed: col("--bad") };
  for (const p of pts) { g.fillStyle = cc[p.e.q] || col("--mut"); g.beginPath(); g.arc(X(p.date), Y(p.v), 3, 0, 7); g.fill(); }
  g.strokeStyle = col("--pri"); g.lineWidth = 2; g.beginPath();
  pts.forEach((p, i) => { const w = pts.slice(Math.max(0, i - 4), i + 1); const m = w.reduce((a, b) => a + b.v, 0) / w.length; i ? g.lineTo(X(p.date), Y(m)) : g.moveTo(X(p.date), Y(m)); }); g.stroke();
  const mx = pts.reduce((a, b) => (b.v > a.v ? b : a)); const rec = pts.filter((p) => p.date >= cutIso);
  g.save(); g.translate(X(mx.date) - 8, Y(mx.v) - 8); g.scale(.25, .25); g.fillStyle = col("--max"); g.fill(new Path2D(PIC.STAR)); g.restore();
  g.font = "16px system-ui"; g.textAlign = "center";
  if (rec.length) { const rm = rec.reduce((a, b) => (b.v > a.v ? b : a)); g.strokeStyle = "#E69F00"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xc, Y(rm.v)); g.lineTo(W - R, Y(rm.v)); g.stroke();
    g.fillStyle = "#E69F00"; g.fillText("◆", X(rm.date), Y(rm.v) + 5); }
  g.strokeStyle = col("--max"); g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(mx.v)); g.lineTo(W - R, Y(mx.v)); g.stroke(); g.setLineDash([]);
}

// Sicherung in ein privates GitHub-Repository
const backupObj = () => ({ app: "fitness-tracker", version: 1, exported: new Date().toISOString(), custom: S.custom, sessions: S.sessions });
let syncing = null;
function syncGitHub() { return (syncing ||= doSync().finally(() => { syncing = null; })); }
async function doSync() {
  if (!S.gh.repo) return;
  $("#status").textContent = "sichere …"; const at = changeNo;
  try {
    await metaSet("gh_pending", true); await GH.upload(backupObj());
    if (changeNo === at) await metaSet("gh_pending", false);
    S.gh.last = new Date().toISOString(); S.gh.msg = ""; await metaSet("gh_last", S.gh.last);
    $("#status").textContent = "auf GitHub gesichert";
  } catch (err) {
    await metaSet("gh_pending", true); S.gh.msg = err.message;
    $("#status").textContent = err.kind === "offline" ? "offline, Sicherung folgt" : "Sicherung fehlgeschlagen";
    if (err.kind !== "offline") $("#status").insertAdjacentHTML("afterbegin", sym("warn", 16) + " ");
  }
  if (S.tab === "data") render();
}
/** Fuehrt einen geladenen Stand ein: neue Einheiten dazu, bei gleicher Einheit gewinnt die neuere Aenderung. */
async function mergeSessions(j) {
  if (!Array.isArray(j?.sessions)) throw new Error("Die Datei enthält keine Einheiten.");
  let added = 0, updated = 0;
  for (const s of j.sessions) {
    const k = S.sessions.findIndex((x) => x.id === s.id);
    if (k < 0) { S.sessions.push(s); added++; } else if ((s.mod || 0) > (S.sessions[k].mod || 0)) { S.sessions[k] = s; updated++; } else continue;
    await dbPut(s);
    if (S.draft?.id === s.id) { S.draft = s; openOnly(s); }
  }
  for (const c of j.custom || []) if (!S.ex[c.code]) { S.custom.push(c); S.ex[c.code] = c; }
  await metaSet("custom", S.custom); await metaSet("seeded", 1);
  return { added, updated };
}
function viewGitHub() {
  const g = S.gh, last = g.last ? new Date(g.last).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "noch nie";
  return `<div class="card"><h2>Automatische Sicherung (GitHub)</h2>
    <p>Status: <b>${g.repo ? "Verbunden mit " + esc(g.repo) : "Nicht eingerichtet"}</b><br><span class="mut">Letzte Sicherung: ${last}</span></p>
    ${g.msg ? `<p class="hint" style="color:var(--bad)">${esc(g.msg)}</p>` : ""}
    <p class="mut">Nach „Fertig“ wird automatisch gesichert. Ohne Internet wird es nachgeholt, sobald wieder Verbindung besteht. Es werden nur private Repositorys akzeptiert.</p>
    ${g.repo ? `<div class="row"><button class="b pri" data-act="ghsync">Jetzt sichern</button><button class="b" data-act="ghload">Aus GitHub laden</button></div>` : ""}
    <details ${g.repo ? "" : "open"} style="margin-top:10px"><summary class="mut">Zugang ${g.repo ? "ändern" : "einrichten"}</summary>
      <label class="mut" for="ghRepo">Privates Repository</label><input id="ghRepo" value="${esc(g.repo)}" placeholder="benutzername/fitness-daten" autocomplete="off" autocapitalize="none" spellcheck="false">
      <label class="mut" for="ghTok" style="display:block;margin-top:8px">Zugriffsschlüssel (Token)</label><input id="ghTok" type="password" placeholder="${g.repo ? "gespeichert – leer lassen zum Behalten" : "github_pat_…"}" autocomplete="off">
      <div class="row" style="margin-top:10px"><button class="b pri" data-act="ghconnect">Verbinden</button>${g.repo ? '<button class="b red" data-act="ghdisc">Trennen</button>' : ""}</div></details>
    <div class="mut" id="ghMsg" style="margin-top:6px"></div></div>`;
}

// Daten
function viewData() {
  const own = S.sessions.filter((s) => s.src === "app").length;
  return `<div class="card"><h2>Gespeicherte Daten</h2><p>${S.sessions.length} Einheiten (${own} in der App erfasst, ${S.sessions.length - own} importiert).</p>
    <p class="mut">Die Daten liegen auf diesem Gerät${S.gh.repo ? " und als Sicherung auf GitHub" : ". Richte unten die automatische Sicherung ein oder exportiere regelmäßig"}.</p>
    <div class="row"><button class="b pri" data-act="exjson">Sicherung (JSON)</button><button class="b" data-act="excsv">Tabelle (CSV)</button></div>
    <h3>Sicherung einspielen</h3><input type="file" id="imp" accept="application/json,.json"><div class="mut" id="impMsg"></div>
    <h3>Speicher</h3><button class="b" data-act="persist">Dauerhaft speichern anfordern</button><div class="mut" id="persMsg"></div></div>
    ${viewGitHub()}
    <div class="card"><h2>Übungen</h2><button class="b" data-act="newex">+ Eigene Übung anlegen</button>
    <p class="mut">Geräte ohne Namen (102, HS110) tragen den Hinweis „Name offen“.</p></div>`;
}

// Einstellungen (nur auf diesem Geraet, nicht in der Sicherung)
function viewSettings() {
  const opt = (k, n) => `<button class="dz ${LOOK.design() === k ? "on" : ""}" data-act="design" data-v="${k}" aria-pressed="${LOOK.design() === k}">
    <span class="pv" data-design="${k}"><i>Training</i><span class="pg">${["Brust", "Rücken", "Beine"].map((g) => `<span class="tile" style="--c:${gColor(g)}">${groupIcon(g, 28)}</span>`).join("")}</span><u></u></span><span class="nm2">${n}</span></button>`;
  return `<div class="card"><h2>Design</h2><div class="dzs">${opt("a", "Ruhig")}${opt("b", "Farbflächen")}</div></div>
    <div class="card"><h2>Helligkeit</h2><div class="row">${[["auto", "Wie Handy"], ["light", "Hell"], ["dark", "Dunkel"]].map(([k, n]) => `<button class="chip ${LOOK.mode() === k ? "on" : ""}" data-act="mode" data-v="${k}" aria-pressed="${LOOK.mode() === k}">${n}</button>`).join("")}</div></div>
    <div class="card"><h2>Version ${VERSION}</h2><p class="mut" style="margin:0 0 8px">Testphase. Die erste fertige Fassung wird Version 1.0.</p>
      <details><summary class="mut">Bisherige Versionen</summary><table class="hist ver">${CHANGES.map(([v, d, t]) => `<tr><td><b>${v}</b></td><td>${esc(t)}<div class="mut">${d}</div></td></tr>`).join("")}</table></details></div>`;
}
function download(name, text, type) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportCsv() {
  const rows = [["datum", "code", "uebung", "variante", "band", "satz", "wdh", "kg", "dropsatz", "bewertung", "schmerz", "1rm_test", "einzeln", "koffein_mg", "heiss", "notiz"]];
  for (const s of [...S.sessions].sort((a, b) => a.date.localeCompare(b.date)))
    for (const e of s.entries) e.s.forEach((x, j) => rows.push([s.date, e.c, exName(e.c), e.v || "", e.b ?? "", j + 1, x.r ?? "", x.w ?? "", x.d ? 1 : 0, e.q || "", e.h ? 1 : 0, e.t ? 1 : 0, e.u ? 1 : 0, s.caf, s.heat ? 1 : 0, (e.x || "") + (s.note ? " | " + s.note : "")]));
  return "﻿" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
}

// Auswahl-Sheet (Gruppen -> Uebungs-Kacheln), Info-Sheet und Bestaetigungsdialog
function openSheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="in">${html}</div>`; s.hidden = false; }
function closeSheet() { $("#sheet").hidden = true; S.pick = null; S.sheet = null; }
function groupExercises(g) { return exList().filter((x) => g === "Alle" || groupsOf(x.code).includes(g)).sort(sortEx); }

function askConfirm(title, text, okLabel = "Löschen") {
  return new Promise((res) => {
    const d = document.createElement("div"); d.id = "dlg";
    d.innerHTML = `<div class="box"><h2>${esc(title)}</h2><p>${text}</p>
      <div class="row"><button class="b" data-r="0" style="flex:1">Abbrechen</button><button class="b danger" data-r="1" style="flex:1">${esc(okLabel)}</button></div></div>`;
    d.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b || e.target === d) { d.remove(); res(b ? b.dataset.r === "1" : false); } });
    document.body.appendChild(d);
  });
}

function lastInfo(code) {
  const h = exHistory(code)[0]; if (!h) return "noch nie gemacht";
  return `${shortDate(h.date)} · ${volLine(h.e)}`;
}
// weiche Trennstellen fuer lange Namen in schmalen Kacheln
const shy = (s) => s.replace(/(?<=[a-zäöüß]{3})(?=(?:streckung|beugung|maschine|presse|drücken|rotation|heben)(?![a-zäöüß]))/g, "\u00AD");
function exTile(x, inSession, group) {
  const gs = groupsOf(x.code), col = gColor(group && group !== "Alle" ? group : (gs[0] || "Alle"));
  const sub = [/^(\d|HS|S1)/.test(x.code) ? x.code : null, gs[0]].filter(Boolean).join(" · ");
  // die ganze Kachel waehlt die Uebung aus, nur das "i" oeffnet die Info
  return `<div class="tile pickable" data-act="addex" data-c="${x.code}" style="--c:${col}">
    <button class="ti" data-act="addex" data-c="${x.code}" aria-label="${esc(x.name)} wählen">${iconOf(x.code, 52)}</button>
    <button class="inf" data-act="info" data-c="${x.code}" aria-label="Info zu ${esc(x.name)}">i</button>
    <div class="nm">${esc(shy(x.name))}</div><div class="sb">${esc(sub)}</div><div class="sb last">${esc(lastInfo(x.code))}</div>
    <div class="bd">${inSession ? '<span class="tag dabei">dabei</span>' : ""}${x.unnamed ? '<span class="tag">Name offen</span>' : ""}</div></div>`;
}
function renderPick() {
  const p = S.pick; if (!p) return; S.sheet = null;
  if (!p.group) {
    openSheet(`<div class="row sp"><h2>Muskelgruppe wählen</h2><button class="chip" data-act="close">✕</button></div>
      <div class="grid" style="margin-top:10px">${GROUPS.map((g) => {
        const l = groupExercises(g.n);
        return `<button class="gt" style="--c:${g.c}" data-act="group" data-g="${g.n}">${groupIcon(g.n, 52)}<b>${g.n}</b><span class="sb">${l.length} Übungen</span></button>`;
      }).join("")}</div>`);
    return;
  }
  const g = GROUPS.find((x) => x.n === p.group);
  openSheet(`<div class="row sp"><div class="row"><button class="chip" data-act="groups">‹</button><h2 style="margin:0">${g.n}</h2></div><button class="chip" data-act="close">✕</button></div>
    <input id="pickQ" placeholder="Suchen …" value="${esc(p.q || "")}" style="margin:10px 0">
    <div class="grid" id="pickG">${pickGrid()}</div>`);
  const qi = $("#pickQ"); if (p.q) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
}
// Kacheln einer Gruppe: zuerst Uebungen mit dieser Gruppe als Schwerpunkt, dann die, bei denen sie mitarbeitet
function pickGrid() {
  const p = S.pick, q = (p.q || "").toLowerCase(); const inS = new Set(S.draft.entries.map((e) => e.c));
  const l = groupExercises(p.group).filter((x) => !q || (x.name + " " + x.code).toLowerCase().includes(q));
  if (!l.length) return '<span class="mut">Nichts gefunden.</span>';
  const tiles = (a) => a.map((x) => exTile(x, inS.has(x.code), p.group)).join("");
  if (p.group === "Alle") return tiles(l);
  const main = l.filter((x) => groupsOf(x.code)[0] === p.group), more = l.filter((x) => groupsOf(x.code)[0] !== p.group);
  return tiles(main) + (more.length ? `<h3 class="gsep">Ebenfalls beteiligt</h3>${tiles(more)}` : "");
}
function renderPickGrid() { $("#pickG").innerHTML = pickGrid(); }   // nur die Kacheln (Suchfeld behaelt den Fokus)
function openInfo(code, all = false) {
  const x = S.ex[code] || { name: code }, inf = S.info[code] || {}, st = exStats(code);
  const pts = exSeries(code); const mx = pts.length ? pts.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const cut = new Date(); cut.setMonth(cut.getMonth() - 6); const ci = cut.toISOString().slice(0, 10);
  const rec = pts.filter((q) => q.date >= ci); const rm = rec.length ? rec.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const ts = (q) => setsReps(q.e);
  const gs = groupsOf(code), col = gColor(gs[0] || "Alle");
  const hist = exHistory(code).filter(hfOk); const shown = all ? hist : hist.slice(0, 6);
  S.sheet = { kind: "info", code, all };
  openSheet(`<div class="row sp"><div class="row"><button class="chip" data-act="infoback">‹</button><h2 style="margin:0">${esc(x.name)}</h2></div><button class="chip" data-act="close">✕</button></div>
    <div class="card" style="--c:${col};margin-top:10px"><div class="row" style="flex-wrap:nowrap"><div class="icard">${iconOf(code, 64)}</div>
      <div><div class="mut">${code} · ${esc(MG[x.muscle] || "")}${x.brand ? " · " + ({ fitx: "FitX", hammer_strength: "Hammer Strength", cable: "Seilzug", free_weight: "Hantel/Frei", bodyweight: "Körpergewicht", other: "Sonstiges" }[x.brand] || "") : ""}</div>
      <div>${gs.map((g) => `<span class="tag grp" style="--c:${gColor(g)}">${g}</span>`).join(" ")}</div></div></div></div>
    <div class="card"><h3 style="margin-top:0">Beteiligte Muskeln</h3><p style="margin:4px 0"><b>Haupt:</b> ${esc(inf.p || "–")}</p>${inf.s ? `<p style="margin:4px 0"><b>Zusätzlich:</b> ${esc(inf.s)}</p>` : ""}
      <h3>Ausführung</h3><p style="margin:4px 0">${esc(inf.t || "Noch keine Beschreibung hinterlegt.")}</p></div>
    <div class="card"><div class="row sp"><h3 style="margin:0">Letzte Einheiten</h3>${hfBar()}</div>
      ${shown.length || S.hf ? histRows(shown) : '<p class="mut">Noch keine Einheiten.</p>'}
      ${hist.length > 6 ? `<button class="b" data-act="${all ? "infoless" : "infoall"}" data-c="${code}" style="width:100%;margin-top:8px">${all ? "Weniger anzeigen" : `Gesamten Verlauf anzeigen (${hist.length})`}</button>` : ""}</div>
    <div class="card"><h3 style="margin-top:0">Kurve</h3>
      <canvas id="chart2" style="height:200px"></canvas><div class="mut">${CURVE_TXT}</div>
      ${mx ? `<p style="margin:6px 0">${STARDOT} <b>Maximum:</b> ${fmt(mx.v)} kg (${dDE(mx.date)}; ${ts(mx)})<br>
      ${rm ? `${DIA} <b>Beste letzte 6 Monate:</b> ${fmt(rm.v)} kg (${dDE(rm.date)}; ${ts(rm)}) = ${fmt(rm.v / mx.v * 100, 0)} %` : `${DIA} In den letzten 6 Monaten keine saubere Einheit.`}</p>` : '<p class="mut">Noch keine auswertbaren Daten.</p>'}
      <p class="mut" style="margin:4px 0">Typische Gewichtsstufe: ${fmt(x.step)} kg · ${st.n} Einheiten</p></div>`);
  drawChart(code, "chart2");
}

// ------------------------------------------------------------------ Aktionen
function newEntry(code) {
  // Saetze x Wiederholungen aus dem Standard-Volumen der Einheit, Gewicht aus dem Vorschlag (sonst zuletzt verwendet)
  const sg = suggest(code, "", null, S.draft?.id), v = volOf(S.draft);
  const w = sg ? (sg.w ?? mainW(sg.last.e)) : null;
  const sets = Array.from({ length: v.n }, () => ({ r: v.r, w, d: false }));
  const e = { c: code, v: "", b: sg?.last.e.b ?? null, q: "unrated", h: 0, u: 0, t: 0, s: sets };
  if (sg?.last.e.v) e.v = sg.last.e.v;
  Object.defineProperty(e, "_sg", { value: sg, enumerable: false, writable: true });
  return e;
}
const setOpen = (e, on) => Object.defineProperty(e, "_open", { value: on, enumerable: false, writable: true, configurable: true });
function openOnly(d) { if (d) d.entries.forEach((x, k) => setOpen(x, k === d.entries.length - 1)); S.headOpen = false; }
function showEntry(i) { const c = document.querySelector(`.ecard[data-i="${i}"]`); if (c) c.scrollIntoView({ block: "start", behavior: "smooth" }); }
function refreshSg(e) {
  const sg = suggest(e.c, e.v, e.b, S.draft.id);
  Object.defineProperty(e, "_sg", { value: sg, enumerable: false, writable: true });
}

document.addEventListener("click", async (ev) => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act, i = +t.dataset.i, j = +t.dataset.j, v = t.dataset.v, d = S.draft, e = d?.entries[i];
  // in der Uebersicht nach "Fertig": Antippen eines Streifens nimmt die Einheit wieder in Bearbeitung
  if (S.review && d && (a === "toggle" || a === "head")) { S.review = false; await metaSet("draft", d.id); }
  switch (a) {
    case "tab": S.tab = t.dataset.tab; S.detail = null; break;
    case "design": case "mode": LOOK.set(a, v); LOOK.apply(); break;
    case "newcaf": newCaf = +v; document.querySelectorAll("#newCaf .chip").forEach((c) => c.classList.toggle("on", +c.dataset.v === newCaf)); return;
    case "start": {
      const date = $("#newDate").value || today();
      const ex = S.sessions.find((s) => s.date === date && s.src === "app");
      S.draft = ex || { id: uid(), date, caf: newCaf, heat: 0, note: "", src: "app", vol: { ...newVol }, entries: [] };
      openOnly(S.draft); newDate = ""; newVol = { ...DEF_VOL }; await metaSet("draft", S.draft.id); persistDraft(); break;
    }
    case "open": await flushDraft(); closeSheet(); S.review = false; S.draft = S.sessions.find((s) => s.id === t.dataset.id); openOnly(S.draft); S.tab = "train"; await metaSet("draft", S.draft.id); break;
    case "allsessions": openAllSessions(); return;
    case "newtrain": S.draft = null; S.review = false; window.scrollTo(0, 0); break;
    case "hf": {   // Bewertungsfilter umschalten, offenes Fenster mit gleicher Scrollposition neu zeichnen
      S.hf = S.hf === v ? null : v;
      const sh = $("#sheet"), y = $("#sheet .in")?.scrollTop || 0;
      if (!sh.hidden && S.sheet) { S.sheet.kind === "hist" ? openHistList(S.sheet.code) : openInfo(S.sheet.code, S.sheet.all); $("#sheet .in").scrollTop = y; return; }
      break;
    }
    case "nvol": newVol[t.dataset.k] = Math.max(1, newVol[t.dataset.k] + +t.dataset.d); break;
    case "dvol": d.vol = { ...volOf(d) }; d.vol[t.dataset.k] = Math.max(1, d.vol[t.dataset.k] + +t.dataset.d); persistDraft(); break;
    case "head": S.headOpen = !S.headOpen; break;
    case "toggle": { const was = e._open; d.entries.forEach((x) => setOpen(x, false)); setOpen(e, !was); S.headOpen = false; render(); if (!was) showEntry(i); return; }
    case "histlist": openHistList(t.dataset.c); return;
    case "finish":   // Einheit abschliessen, aber als Uebersicht stehen lassen
      await flushDraft(); d.entries.forEach((x) => setOpen(x, false)); S.headOpen = false; S.review = true;
      await metaSet("draft", null); render(); window.scrollTo(0, 0); syncGitHub(); return;
    case "ghconnect": {
      const m = $("#ghMsg"); m.textContent = "Prüfe Zugang …";
      try { S.gh.repo = await GH.connect($("#ghRepo").value, $("#ghTok").value); S.gh.msg = ""; } catch (err) { m.textContent = err.message; return; }
      await flushDraft(); render(); await syncGitHub(); return;
    }
    case "ghsync": await flushDraft(); await syncGitHub(); return;
    case "ghload": {
      $("#ghMsg").textContent = "Lade …"; let msg;
      try {
        await flushDraft();
        const { data, sha } = await GH.download(); const r = await mergeSessions(data); await GH.accept(sha); S.gh.msg = "";
        msg = `${r.added} Einheiten ergänzt, ${r.updated} aktualisiert.`; await syncGitHub();
      } catch (err) { msg = err.message; }
      render(); if ($("#ghMsg")) $("#ghMsg").textContent = msg; return;
    }
    case "ghdisc":
      if (!(await askConfirm("Verbindung trennen?", "Der Zugriffsschlüssel wird von diesem Gerät gelöscht. Deine Einheiten hier und die Sicherung auf GitHub bleiben erhalten.", "Trennen"))) return;
      await GH.disconnect(); S.gh = { repo: "", last: S.gh.last, msg: "" }; break;
    case "delsession": if (await askConfirm("Einheit löschen?", `Die Einheit vom <b>${dDE(d.date)}</b> mit ${d.entries.length} Übung(en) wird <b>endgültig gelöscht</b>. Das lässt sich nicht rückgängig machen.`, "Endgültig löschen")) { clearTimeout(saveTimer); saveTimer = null; await dbDel(d.id); S.sessions = S.sessions.filter((s) => s.id !== d.id); S.draft = null; await metaSet("draft", null); await metaSet("gh_pending", true); render(); syncGitHub(); return; } else return;
    case "caf": d.caf = +v; persistDraft(); break;
    case "pick": S.pick = { group: null, q: "" }; renderPick(); return;
    case "group": S.pick = { group: t.dataset.g, q: "" }; renderPick(); return;
    case "groups": S.pick = { group: null, q: "" }; renderPick(); return;
    case "info": openInfo(t.dataset.c); return;
    case "infoback": if (S.pick) renderPick(); else closeSheet(); return;
    case "infoex": openInfo(t.dataset.c); return;
    case "infoall": openInfo(t.dataset.c, true); return;
    case "infoless": openInfo(t.dataset.c, false); return;
    case "close": closeSheet(); return;
    case "addex": {   // neue Uebung unten anhaengen, die anderen einklappen
      const ne = newEntry(t.dataset.c); d.entries.forEach((x) => setOpen(x, false)); setOpen(ne, true); d.entries.push(ne);
      S.headOpen = false; closeSheet(); persistDraft(); render(); showEntry(d.entries.length - 1); return;
    }
    case "delentry": if (await askConfirm("Übung entfernen?", `<b>${esc(exName(e.c))}</b> wird aus dieser Einheit entfernt, samt aller eingetragenen Sätze.`, "Entfernen")) { d.entries.splice(i, 1); persistDraft(); } else return; break;
    case "wminus": case "wplus": {
      const step = S.ex[e.c]?.step || 2.5, old = mainW(e) ?? 0, nw = Math.max(0, +(old + (a === "wplus" ? step : -step)).toFixed(2));
      e.s.forEach((x) => { if (!x.d && (x.w == null || x.w === old)) x.w = nw; }); refreshSg(e); persistDraft(); break;
    }
    case "addset": { const l = e.s.filter((x) => !x.d).slice(-1)[0]; e.s.push({ r: l?.r ?? 12, w: l?.w ?? null, d: false }); persistDraft(); break; }
    case "adddrop": { const l = e.s[e.s.length - 1]; e.s.push({ r: null, w: l?.w ? +(l.w * 0.7).toFixed(1) : null, d: true }); persistDraft(); break; }
    case "delset": e.s.splice(j, 1); persistDraft(); break;
    case "rate": e.q = e.q === v ? "unrated" : v; persistDraft(); break;
    case "band": e.b = v === "" ? null : +v; refreshSg(e); persistDraft(); break;
    case "histtab": S.hist = v; break;
    case "exdetail": S.detail = t.dataset.c; break;
    case "back": S.detail = null; break;
    case "exjson": download(`fitness-sicherung-${today()}.json`, JSON.stringify({ app: "fitness-tracker", version: 1, exported: new Date().toISOString(), custom: S.custom, sessions: S.sessions }), "application/json"); return;
    case "excsv": download(`fitness-${today()}.csv`, exportCsv(), "text/csv"); return;
    case "persist": { const ok = navigator.storage?.persist ? await navigator.storage.persist() : false; $("#persMsg").textContent = ok ? "Speicher ist dauerhaft geschützt." : "Vom Browser nicht gewährt – bitte regelmäßig exportieren."; return; }
    case "newex": {
      const name = prompt("Name der Übung?"); if (!name) return;
      const mg = prompt("Muskelgruppe? (" + Object.values(MG).join(", ") + ")", "Brust") || "Unbekannt";
      const key = Object.keys(MG).find((k) => MG[k].toLowerCase() === mg.toLowerCase()) || "unbekannt";
      const x = { code: "X" + Date.now().toString(36).slice(-4).toUpperCase(), name, brand: "other", load: "stack", muscle: key, step: 2.5, custom: true };
      S.custom.push(x); S.ex[x.code] = x; await metaSet("custom", S.custom); break;
    }
  }
  render();
});

document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.id === "newDate") { newDate = t.value; return; }
  if (t.id === "pickQ") { S.pick.q = t.value; renderPickGrid(); return; }
  if (t.id === "dDate") { S.draft.date = t.value; persistDraft(); return; }
  if (t.id === "dNote") { S.draft.note = t.value; persistDraft(); return; }
  const f = t.dataset.f; if (!f) return;
  const d = S.draft, i = +t.dataset.i, j = +t.dataset.j, e = d?.entries[i];
  const num = (s) => { const n = parseFloat(String(s).replace(",", ".")); return isNaN(n) ? null : n; };
  if (f === "mainw") {
    const old = mainW(e), nw = num(t.value);
    e.s.forEach((x, k) => { if (!x.d && (x.w == null || x.w === old)) { x.w = nw; const inp = document.querySelector(`[data-f=sw][data-i="${i}"][data-j="${k}"]`); if (inp) inp.value = nw ?? ""; } });
  } else if (f === "sw") e.s[j].w = num(t.value);
  else if (f === "sr") e.s[j].r = num(t.value);
  else if (f === "x") e.x = t.value;
  persistDraft();
});
document.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.id === "dHeat") { S.draft.heat = t.checked ? 1 : 0; persistDraft(); return; }
  if (t.id === "imp") {
    try {
      const j = JSON.parse(await t.files[0].text()); let n = 0;
      for (const s of j.sessions || []) { await dbPut(s); const k = S.sessions.findIndex((x) => x.id === s.id); k < 0 ? S.sessions.push(s) : (S.sessions[k] = s); n++; }
      for (const c of j.custom || []) if (!S.ex[c.code]) { S.custom.push(c); S.ex[c.code] = c; }
      await metaSet("custom", S.custom); await metaSet("seeded", 1); render(); $("#impMsg").textContent = `${n} Einheiten eingespielt.`;
    } catch (err) { $("#impMsg").textContent = "Datei nicht lesbar: " + err.message; }
    return;
  }
  const f = t.dataset.f; if (!f) return;
  const e = S.draft.entries[+t.dataset.i];
  if (f === "u" || f === "t" || f === "h") { e[f] = t.checked ? 1 : 0; persistDraft(); }
  if (f === "vp") {
    const m = /^([emw]?)([tmh]?)(\d?)$/.exec(e.v || "") || ["", "", "", ""]; const parts = { w: m[1], d: m[2], p: m[3] };
    parts[t.dataset.p] = t.value; e.v = parts.w + parts.d + parts.p; refreshSg(e); persistDraft(); render();
  }
});

// ------------------------------------------------------------------ Start
document.querySelectorAll("#tabs button").forEach((b) => b.insertAdjacentHTML("afterbegin", PIC.svg("nav" + b.dataset.tab, 28)));
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => { LOOK.apply(); if (S.detail) drawChart(S.detail); });
(async function boot() {
  try {
    db = await openDb();
    const exs = await (await fetch("data/exercises.json", { cache: "no-cache" })).json();
    exs.exercises.forEach((x) => (S.ex[x.code] = x));
    try { S.info = await (await fetch("data/info.json", { cache: "no-cache" })).json(); } catch (_) { S.info = {}; }
    // Historie ist optional (liegt nur lokal, wird nicht mit gehostet); sonst per "Sicherung einspielen"
    if (!(await metaGet("seeded"))) {
      try {
        const r = await fetch("data/history.json");
        if (r.ok) { const h = await r.json(); if (Array.isArray(h.sessions)) { for (const s of h.sessions) await dbPut(s); await metaSet("seeded", h.sessions.length); } }
      } catch (_) { /* keine Historie vorhanden */ }
    }
    S.custom = (await metaGet("custom")) || []; S.custom.forEach((x) => (S.ex[x.code] = x));
    S.sessions = await dbAll();
    // Tippfehler aus den Notizen: Geraet 99 gibt es nicht, gemeint war 09
    for (const s of S.sessions) if (s.entries.some((e) => e.c === "99")) {
      s.entries.forEach((e) => { if (e.c === "99") e.c = "09"; }); s.mod = Date.now(); await dbPut(s); await metaSet("gh_pending", true);
    }
    const id = await metaGet("draft"); if (id) { S.draft = S.sessions.find((s) => s.id === id) || null; openOnly(S.draft); }
    GH.init({ get: metaGet, set: metaSet });
    S.gh = { repo: await GH.repo(), last: await metaGet("gh_last"), msg: "" };
    render();
    const retry = async () => { if (S.gh.repo && !S.draft && (await metaGet("gh_pending"))) syncGitHub(); };
    window.addEventListener("online", retry); retry();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  } catch (err) { $("#main").innerHTML = `<div class="card">Fehler beim Start: ${esc(err.message)}</div>`; }
})();
