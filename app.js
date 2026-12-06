"use strict";
/* Fitness Tracker (PWA). Daten liegen lokal in IndexedDB; Startdaten aus data/seed.json. */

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
const RATING = { clean: ["✅ sauber", "ok"], limit: ["🥵 Limit", "lim"], failed: ["❌ nicht geschafft", "bad"] };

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
const S = { tab: "train", hist: "sessions", ex: {}, custom: [], sessions: [], draft: null, detail: null };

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
function history(code, excludeId) {
  const out = [];
  for (const s of S.sessions) { if (s.id === excludeId) continue; for (const e of s.entries) if (e.c === code) out.push({ date: s.date, e }); }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
function suggest(code, v, b, excludeId) {
  const h = history(code, excludeId).filter((x) => (x.e.v || "") === (v || "") && (x.e.b ?? null) === (b ?? null));
  const hh = h.length ? h : history(code, excludeId);
  if (!hh.length) return null;
  const step = S.ex[code]?.step || 2.5;
  const last = hh[0].e, prev = hh[1]?.e;
  const w = mainW(last);
  if (w == null) return { last: hh[0], w: null, text: "" };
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
function lastLine(h) {
  if (!h) return "";
  const e = h.e, t = topSet(e); const n = e.s.filter((x) => !x.d).length;
  const rr = [...new Set(e.s.filter((x) => !x.d).map((x) => x.r))];
  const r = rr.length === 1 ? rr[0] : e.s.filter((x) => !x.d).map((x) => x.r ?? "?").join("/");
  return `${dDE(h.date)}: ${t ? fmt(t.w) + " kg" : "–"} · ${n}×${r}${e.q && e.q !== "unrated" ? " · " + RATING[e.q][0] : ""}`;
}

// ------------------------------------------------------------------ Speichern
let saveTimer;
function persistDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    if (!S.draft) return;
    await dbPut(S.draft);
    const i = S.sessions.findIndex((s) => s.id === S.draft.id);
    if (i < 0) S.sessions.push(S.draft); else S.sessions[i] = S.draft;
    $("#status").textContent = "gespeichert";
  }, 250);
}

// ------------------------------------------------------------------ Rendering
function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const m = $("#main");
  if (S.tab === "train") { $("#title").textContent = S.draft ? `Training ${dDE(S.draft.date)}` : "Training"; m.innerHTML = S.draft ? viewDraft() : viewStart(); }
  else if (S.tab === "hist") { $("#title").textContent = "Verlauf"; m.innerHTML = S.detail ? viewExDetail(S.detail) : viewHist(); if (S.detail) drawChart(S.detail); }
  else { $("#title").textContent = "Daten"; m.innerHTML = viewData(); }
}

function viewStart() {
  const recent = [...S.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return `${S.sessions.length ? "" : '<div class="card hint">Noch keine Historie auf diesem Gerät. Unter „Daten“ → „Sicherung einspielen“ kannst du <b>app_sicherung.json</b> laden.</div>'}
    <div class="card"><h2>Neues Training</h2>
    <label class="mut">Datum</label><input type="date" id="newDate" value="${today()}">
    <h3>Koffein (mg)</h3><div class="row" id="newCaf">${[0, 200, 300, 400].map((v) => `<button class="chip ${v === 0 ? "on" : ""}" data-act="newcaf" data-v="${v}">${v}</button>`).join("")}</div>
    <h3>&nbsp;</h3><button class="b pri" data-act="start" style="width:100%">Training starten</button></div>
    ${recent.length ? `<div class="card"><h2>Zuletzt</h2><div class="list">${recent.map(sessionRow).join("")}</div></div>` : ""}`;
}
let newCaf = 0;

function sessionRow(s) {
  const names = s.entries.map((e) => exName(e.c)).slice(0, 4).join(", ") + (s.entries.length > 4 ? " …" : "");
  return `<div class="it" data-act="open" data-id="${s.id}"><div><b>${dDE(s.date)}</b> <span class="tag">${s.entries.length} Üb.</span>
    <div class="mut">${esc(names)}</div></div><span>›</span></div>`;
}

function viewDraft() {
  const d = S.draft;
  return `<div class="card"><div class="row sp"><div class="row"><input type="date" id="dDate" value="${d.date}" style="width:auto"></div>
    <label class="row"><input type="checkbox" id="dHeat" ${d.heat ? "checked" : ""}> 🌡 heiß</label></div>
    <h3>Koffein (mg)</h3><div class="row">${[0, 200, 300, 400].map((v) => `<button class="chip ${d.caf === v ? "on" : ""}" data-act="caf" data-v="${v}">${v}</button>`).join("")}</div>
    <h3>Notiz zur Einheit</h3><input id="dNote" value="${esc(d.note)}" placeholder="z. B. Hungerast, Erkältung, wenig Schlaf"></div>
    ${d.entries.map((e, i) => viewEntry(e, i)).join("")}
    <button class="b pri" data-act="pick" style="width:100%;margin-bottom:10px">+ Übung hinzufügen</button>
    <div class="row"><button class="b" data-act="finish" style="flex:1">Fertig</button>
    <button class="b red" data-act="delsession">Einheit löschen</button></div>`;
}

function viewEntry(e, i) {
  const ex = S.ex[e.c] || { name: e.c, load: "stack", step: 2.5 };
  const h = history(e.c, S.draft.id)[0];
  const sg = e._sg;
  const nWork = e.s.filter((x) => !x.d).length;
  const best = (() => { const hs = history(e.c, S.draft.id).map((x) => e1rm(x.e)).filter(Boolean); return hs.length ? Math.max(...hs) : null; })();
  const cur = e1rm(e);
  return `<div class="card" data-i="${i}">
   <div class="row sp"><h2 style="margin:0">${esc(ex.name)} ${ex.unnamed ? '<span class="tag">Name offen</span>' : ""}</h2>
   <button class="chip" data-act="delentry" data-i="${i}" aria-label="entfernen">✕</button></div>
   <div class="mut">${e.c}${e.v ? " · " + e.v : ""}${ex.step ? " · Stufe " + fmt(ex.step) + " kg" : ""}</div>
   ${h ? `<div class="hint">Letztes Mal – ${esc(lastLine(h))}${sg && sg.text ? `<br><b>Vorschlag:</b> ${fmt(sg.w)} kg (${esc(sg.text)})` : ""}</div>` : ""}
   <div class="row" style="justify-content:center;margin:6px 0"><button class="chip" data-act="wminus" data-i="${i}">−</button>
     <input class="big" inputmode="decimal" data-f="mainw" data-i="${i}" value="${mainW(e) ?? ""}" placeholder="kg">
     <button class="chip" data-act="wplus" data-i="${i}">+</button></div>
   ${e.s.map((s, j) => `<div class="set"><span class="lbl">${s.d ? "Drop" : j + 1}</span>
     <input class="n" inputmode="decimal" data-f="sw" data-i="${i}" data-j="${j}" value="${s.w ?? ""}" placeholder="kg">
     <span>×</span><input class="n" inputmode="numeric" data-f="sr" data-i="${i}" data-j="${j}" value="${s.r ?? ""}" placeholder="Wdh">
     <button class="chip" data-act="delset" data-i="${i}" data-j="${j}">−</button></div>`).join("")}
   <div class="row"><button class="chip" data-act="addset" data-i="${i}">+ Satz</button><button class="chip" data-act="adddrop" data-i="${i}">+ Dropsatz</button></div>
   <h3>Bewertung</h3><div class="row">${Object.entries(RATING).map(([k, [t, c]]) => `<button class="chip ${c} ${e.q === k ? "on" : ""}" data-act="rate" data-i="${i}" data-v="${k}">${t}</button>`).join("")}</div>
   ${cur ? `<div class="mut" style="margin-top:6px">geschätztes 1RM ${fmt(cur)} kg${best ? ` · bisheriger Bestwert ${fmt(best)} kg${cur > best ? " 🏆 neuer Rekord" : ""}` : ""}</div>` : ""}
   <details ${e.b != null || e.h || e.x || e.u || e.t || e.v ? "open" : ""}><summary class="mut" style="margin-top:8px">Details (Band, Variante, Schmerz, Notiz)</summary>
     <h3>Terraband (Anzahl ▪)</h3><div class="row">${[null, 1, 2, 3, 4, 5].map((v) => `<button class="chip ${((e.b ?? null) === v) ? "on" : ""}" data-act="band" data-i="${i}" data-v="${v ?? ""}">${v ?? "kein"}</button>`).join("")}</div>
     ${e.c === "07" ? variantUi(e, i) : ""}
     <div class="row" style="margin-top:8px"><label class="row"><input type="checkbox" data-f="u" data-i="${i}" ${e.u ? "checked" : ""}> einzeln (einbeinig/einarmig)</label>
     <label class="row"><input type="checkbox" data-f="t" data-i="${i}" ${e.t ? "checked" : ""}> 1RM-Test</label>
     <label class="row"><input type="checkbox" data-f="h" data-i="${i}" ${e.h ? "checked" : ""}> ⛑ Schmerz/Beschwerde</label></div>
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
function exSeries(code) {
  const pts = [];
  for (const s of S.sessions) for (const e of s.entries) if (e.c === code) { const v = e1rm(e); if (v) pts.push({ date: s.date, v, e }); }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}
function viewExDetail(code) {
  const pts = exSeries(code);
  const mx = pts.length ? pts.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const cut = new Date(); cut.setMonth(cut.getMonth() - 6); const cutIso = cut.toISOString().slice(0, 10);
  const rec = pts.filter((p) => p.date >= cutIso); const rm = rec.length ? rec.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const t = (p) => { const s = topSet(p.e); return s ? `${fmt(s.w)} kg × ${s.r}` : ""; };
  return `<button class="b" data-act="back">‹ Zurück</button><div class="card" style="margin-top:10px"><h2>${esc(exName(code))}</h2>
    <canvas id="chart"></canvas>
    <div class="mut">Punkte: geschätztes 1RM je Einheit · Linie: Mittel über 5 Einheiten · ⭐ Maximum · ◆ beste letzte 6 Monate</div>
    ${mx ? `<p>⭐ <b>Maximum:</b> ${fmt(mx.v)} kg (${dDE(mx.date)}; ${t(mx)})<br>
    ${rm ? `◆ <b>Beste letzte 6 Monate:</b> ${fmt(rm.v)} kg (${dDE(rm.date)}; ${t(rm)}) = ${fmt(rm.v / mx.v * 100, 0)} % des Maximums` : "◆ In den letzten 6 Monaten nicht trainiert."}</p>` : '<p class="mut">Noch keine auswertbaren Daten.</p>'}</div>`;
}
function drawChart(code) {
  const cv = $("#chart"); if (!cv) return;
  const pts = exSeries(code); const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement); const col = (n) => css.getPropertyValue(n).trim();
  g.fillStyle = col("--mut"); g.font = "11px system-ui"; g.textAlign = "center";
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
  g.font = "16px system-ui"; g.textAlign = "center"; g.fillText("⭐", X(mx.date), Y(mx.v) + 5);
  if (rec.length) { const rm = rec.reduce((a, b) => (b.v > a.v ? b : a)); g.strokeStyle = "#E69F00"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xc, Y(rm.v)); g.lineTo(W - R, Y(rm.v)); g.stroke();
    g.fillStyle = "#E69F00"; g.fillText("◆", X(rm.date), Y(rm.v) + 5); }
  g.strokeStyle = "#CC79A7"; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(mx.v)); g.lineTo(W - R, Y(mx.v)); g.stroke(); g.setLineDash([]);
}

// Daten
function viewData() {
  const own = S.sessions.filter((s) => s.src === "app").length;
  return `<div class="card"><h2>Gespeicherte Daten</h2><p>${S.sessions.length} Einheiten (${own} in der App erfasst, ${S.sessions.length - own} importiert).</p>
    <p class="mut">Alles liegt nur auf diesem Gerät. Exportiere regelmäßig eine Sicherung.</p>
    <div class="row"><button class="b pri" data-act="exjson">Sicherung (JSON)</button><button class="b" data-act="excsv">Tabelle (CSV)</button></div>
    <h3>Sicherung einspielen</h3><input type="file" id="imp" accept="application/json,.json"><div class="mut" id="impMsg"></div>
    <h3>Speicher</h3><button class="b" data-act="persist">Dauerhaft speichern anfordern</button><div class="mut" id="persMsg"></div></div>
    <div class="card"><h2>Übungen</h2><button class="b" data-act="newex">+ Eigene Übung anlegen</button>
    <p class="mut">Geräte ohne Namen (06, 19, 99, 102, HSlat, HSillr, HS110) tragen den Hinweis „Name offen“.</p></div>`;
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

// Auswahl-Sheet
function openSheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="in">${html}</div>`; s.hidden = false; }
function closeSheet() { $("#sheet").hidden = true; }
function pickList(filter = "") {
  const limit = new Date(); limit.setDate(limit.getDate() - 150); const li = limit.toISOString().slice(0, 10);
  const stat = {};
  for (const s of S.sessions) for (const e of s.entries) { const o = (stat[e.c] ||= { n: 0, dates: new Set(), recent: 0 }); o.dates.add(s.date); if (s.date >= li) o.recent++; }
  const t = today();
  const items = exList().map((x) => {
    const st = stat[x.code]; const ds = st ? [...st.dates].sort() : [];
    const last = ds.length ? ds[ds.length - 1] : null; const since = last ? daysBetween(last, t) : null;
    const gaps = ds.slice(-9).map((d, i, a) => i ? daysBetween(a[i - 1], d) : null).filter((v) => v != null).sort((a, b) => a - b);
    const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 14;
    return { x, since, over: since == null ? -999 : since - med, active: st && st.recent >= 3 };
  }).filter((i) => !filter || (i.x.name + " " + i.x.code + " " + (MG[i.x.muscle] || "")).toLowerCase().includes(filter.toLowerCase()));
  items.sort((a, b) => (b.active - a.active) || (b.over - a.over));
  const inSession = new Set(S.draft.entries.map((e) => e.c));
  return items.map((i) => `<div class="it" data-act="addex" data-c="${i.x.code}"><div><b>${esc(i.x.name)}</b> ${inSession.has(i.x.code) ? '<span class="tag">schon dabei</span>' : ""}
    <div class="mut">${i.x.code} · ${MG[i.x.muscle] || ""}${i.since != null ? ` · vor ${i.since} Tg.` : ""}${i.over > 0 && i.active ? " · fällig" : ""}</div></div><span>＋</span></div>`).join("") || '<span class="mut">Nichts gefunden.</span>';
}

// ------------------------------------------------------------------ Aktionen
function newEntry(code) {
  const sg = suggest(code, "", null, S.draft?.id);
  let sets = [];
  if (sg) {
    const lastSets = sg.last.e.s.filter((x) => !x.d);
    sets = lastSets.map((x) => ({ r: x.r, w: sg.w ?? x.w, d: false }));
  }
  if (!sets.length) sets = [0, 1, 2].map(() => ({ r: 12, w: null, d: false }));
  const e = { c: code, v: "", b: sg?.last.e.b ?? null, q: "unrated", h: 0, u: 0, t: 0, s: sets };
  if (sg?.last.e.v) e.v = sg.last.e.v;
  Object.defineProperty(e, "_sg", { value: sg, enumerable: false, writable: true });
  return e;
}
function refreshSg(e) {
  const sg = suggest(e.c, e.v, e.b, S.draft.id);
  Object.defineProperty(e, "_sg", { value: sg, enumerable: false, writable: true });
}

document.addEventListener("click", async (ev) => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act, i = +t.dataset.i, j = +t.dataset.j, v = t.dataset.v, d = S.draft, e = d?.entries[i];
  switch (a) {
    case "tab": S.tab = t.dataset.tab; S.detail = null; break;
    case "newcaf": newCaf = +v; document.querySelectorAll("#newCaf .chip").forEach((c) => c.classList.toggle("on", +c.dataset.v === newCaf)); return;
    case "start": {
      const date = $("#newDate").value || today();
      const ex = S.sessions.find((s) => s.date === date && s.src === "app");
      S.draft = ex || { id: uid(), date, caf: newCaf, heat: 0, note: "", src: "app", entries: [] };
      await metaSet("draft", S.draft.id); persistDraft(); break;
    }
    case "open": S.draft = S.sessions.find((s) => s.id === t.dataset.id); S.tab = "train"; await metaSet("draft", S.draft.id); break;
    case "finish": S.draft = null; await metaSet("draft", null); break;
    case "delsession": if (confirm("Diese Einheit komplett löschen?")) { await dbDel(d.id); S.sessions = S.sessions.filter((s) => s.id !== d.id); S.draft = null; await metaSet("draft", null); } else return; break;
    case "caf": d.caf = +v; persistDraft(); break;
    case "pick": openSheet(`<div class="row sp"><h2>Übung wählen</h2><button class="chip" data-act="close">✕</button></div><input id="pickQ" placeholder="Suchen …"><div class="list" id="pickL" style="margin-top:8px">${pickList()}</div>`); return;
    case "close": closeSheet(); return;
    case "addex": { const ne = newEntry(t.dataset.c); d.entries.push(ne); closeSheet(); persistDraft(); break; }
    case "delentry": if (confirm("Übung aus dieser Einheit entfernen?")) { d.entries.splice(i, 1); persistDraft(); } else return; break;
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
  if (t.id === "pickQ") { $("#pickL").innerHTML = pickList(t.value); return; }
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
(async function boot() {
  try {
    db = await openDb();
    const exs = await (await fetch("data/exercises.json")).json();
    exs.exercises.forEach((x) => (S.ex[x.code] = x));
    // Historie ist optional (liegt nur lokal, wird nicht mit gehostet); sonst per "Sicherung einspielen"
    if (!(await metaGet("seeded"))) {
      try {
        const r = await fetch("data/history.json");
        if (r.ok) { const h = await r.json(); if (Array.isArray(h.sessions)) { for (const s of h.sessions) await dbPut(s); await metaSet("seeded", h.sessions.length); } }
      } catch (_) { /* keine Historie vorhanden */ }
    }
    S.custom = (await metaGet("custom")) || []; S.custom.forEach((x) => (S.ex[x.code] = x));
    S.sessions = await dbAll();
    const id = await metaGet("draft"); if (id) S.draft = S.sessions.find((s) => s.id === id) || null;
    render();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  } catch (err) { $("#main").innerHTML = `<div class="card">Fehler beim Start: ${esc(err.message)}</div>`; }
})();
