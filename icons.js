"use strict";
/* Piktogramme: Figur am Geraet. Koordinaten in einem 64x64-Raster, Blickrichtung meist nach rechts.
   Figur = var(--fig) (Gruppenfarbe), Geraet = var(--eq). */
(function () {
  const pl = (pts, w, col, extra = "") => `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const F = (pts, w = 5) => pl(pts, w, "var(--fig)");
  const E = (pts, w = 3) => pl(pts, w, "var(--eq)");
  const H = (x, y, r = 4.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--fig)"/>`;
  const C = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--eq)"/>`;
  const stack = (x) => `<rect x="${x}" y="8" width="7" height="46" rx="2" fill="var(--eq)" opacity=".55"/>`;
  const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), s = 3.2; const p = (t) => [x2 - s * Math.cos(a + t), y2 - s * Math.sin(a + t)];
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--fig)" stroke-width="1.6" stroke-linecap="round"/><polyline points="${p(0.5).join(",")} ${x2},${y2} ${p(-0.5).join(",")}" fill="none" stroke="var(--fig)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const ground = () => E([[6, 58], [58, 58]], 2);
  // sitzende Seitenansicht: liefert Geraet (Lehne, Sitz, Fuss) und Figur
  const seat = (bx = 14, sy = 42) => ({
    eq: E([[bx, sy - 26], [bx, sy - 3]], 5) + E([[bx, sy], [bx + 18, sy]], 4) + E([[bx + 9, sy], [bx + 9, 58]], 3) + E([[bx - 4, 58], [bx + 24, 58]], 3),
    tx: bx + 6,
  });
  const body = (tx, sy) => H(tx, sy - 30) + F([[tx, sy - 23], [tx, sy - 3]], 7) + F([[tx, sy - 3], [tx + 15, sy - 1]]) + F([[tx + 15, sy - 1], [tx + 16, sy + 12]]);
  const front = () => H(32, 12) + F([[32, 19], [32, 40]], 8);

  const I = {};
  I.chest = () => { const s = seat(); return s.eq + body(s.tx, 42) + F([[s.tx, 21], [s.tx + 8, 25], [s.tx + 22, 25]]) + E([[s.tx + 22, 18], [s.tx + 22, 32]], 3.5) + arrow(s.tx + 26, 25, s.tx + 34, 25); };
  I.fly = () => E([[32, 18], [32, 44]], 13) + E([[13, 10], [13, 30]], 4) + E([[51, 10], [51, 30]], 4) + front() + F([[28, 22], [16, 24], [16, 12]]) + F([[36, 22], [48, 24], [48, 12]]) + F([[29, 40], [27, 56]]) + F([[35, 40], [37, 56]]) + arrow(11, 40, 11, 40.1).slice(0, 0);
  I.row = () => { const s = seat(12); const hx = s.tx + 14; return s.eq + stack(54) + E([[hx, 29], [54, 29]], 2) + body(s.tx, 42) + F([[s.tx, 21], [s.tx + 3, 29], [hx, 29]]) + E([[s.tx + 24, 44], [s.tx + 24, 58]], 3) + arrow(hx + 6, 25, hx + 14, 25).replace(/stroke-width="1.6"/g, 'stroke-width="1.6" transform="rotate(180 ' + (hx + 10) + ' 25)"'); };
  I.lat = () => { const s = seat(16); const bx = s.tx + 12; return s.eq + E([[s.tx + 2, 33], [s.tx + 16, 33]], 3.5) + stack(52) + E([[bx, 5], [bx, 2], [52, 2]], 2) + E([[bx - 8, 5], [bx + 8, 5]], 3.5) + body(s.tx, 42) + F([[s.tx, 20], [s.tx + 8, 17], [bx, 6]]); };
  I.revfly = () => E([[32, 20], [32, 44]], 13) + front() + F([[32, 22], [14, 22]]) + F([[32, 22], [50, 22]]) + C(12, 22, 3.5) + C(52, 22, 3.5) + F([[29, 40], [27, 56]]) + F([[35, 40], [37, 56]]) + arrow(8, 31, 4, 31) + arrow(56, 31, 60, 31);
  I.legpress = () => E([[6, 56], [58, 18]], 2) + E([[10, 50], [22, 34]], 5) + F([[24, 44], [38, 36]]) + F([[38, 36], [46, 24]]) + F([[24, 44], [15, 33]], 7) + H(12, 27) + E([[42, 16], [54, 30]], 4.5);
  I.abd = () => E([[32, 18], [32, 38]], 10) + front() + F([[29, 40], [19, 44], [17, 57]]) + F([[35, 40], [45, 44], [47, 57]]) + E([[10, 42], [10, 56]], 4) + E([[54, 42], [54, 56]], 4) + arrow(13, 50, 6, 50) + arrow(51, 50, 58, 50);
  I.add = () => E([[32, 18], [32, 38]], 10) + front() + F([[29, 40], [19, 44], [17, 57]]) + F([[35, 40], [45, 44], [47, 57]]) + E([[24, 44], [24, 56]], 4) + E([[40, 44], [40, 56]], 4) + arrow(6, 50, 12, 50) + arrow(58, 50, 52, 50);
  I.backext = () => E([[8, 58], [58, 58]], 2) + E([[12, 56], [24, 44]], 4) + E([[26, 40], [36, 34]], 6) + F([[28, 38], [14, 47]]) + F([[28, 38], [43, 29]], 7) + H(50, 27) + E([[10, 44], [20, 38]], 0.1);
  I.hyperext = () => E([[10, 58], [40, 58]], 2) + E([[14, 56], [33, 40]], 3) + E([[27, 35], [37, 44]], 6) + C(15, 51, 3.5) + F([[18, 53], [32, 39]]) + F([[32, 39], [45, 26]], 7) + H(50, 21) + F([[36, 33], [42, 36]], 4);
  I.dragonflag = () => E([[6, 48], [44, 48]], 5) + E([[10, 52], [10, 58]], 3) + E([[40, 52], [40, 58]], 3) + H(16, 41, 4.3) + F([[21, 40], [12, 29], [5, 45]], 4) + F([[22, 41], [36, 28]], 7) + F([[35, 28], [55, 11]]);
  I.legext =() => { const s = seat(12); return s.eq + H(s.tx, 12) + F([[s.tx, 19], [s.tx, 39]], 7) + F([[s.tx, 39], [s.tx + 15, 41]]) + F([[s.tx + 15, 41], [s.tx + 30, 32]]) + E([[s.tx + 26, 30], [s.tx + 34, 36]], 4.5) + arrow(s.tx + 24, 47, s.tx + 34, 42); };
  I.curlseat = () => { const s = seat(12); return s.eq + body(s.tx, 42) + F([[s.tx, 21], [s.tx + 6, 31], [s.tx + 14, 22]]) + E([[s.tx + 8, 36], [s.tx + 20, 36]], 4) + arrow(s.tx + 20, 28, s.tx + 22, 18); };
  I.legcurl = () => { const s = seat(12); return s.eq + H(s.tx, 12) + F([[s.tx, 19], [s.tx, 39]], 7) + F([[s.tx, 39], [s.tx + 17, 40]]) + F([[s.tx + 17, 40], [s.tx + 9, 54]]) + E([[s.tx + 8, 56], [s.tx + 20, 56]], 4); };
  I.legcurllie = () => E([[6, 46], [50, 46]], 5) + E([[10, 52], [10, 58]], 3) + E([[46, 52], [46, 58]], 3) + H(8, 36) + F([[13, 41], [30, 41]], 7) + F([[30, 41], [43, 41]]) + F([[43, 41], [50, 28]]) + E([[48, 24], [56, 32]], 4.5);
  I.calfseat = () => { const s = seat(10, 40); return s.eq.replace(/./g, (c) => c) + H(s.tx, 10) + F([[s.tx, 17], [s.tx, 36]], 7) + F([[s.tx, 36], [s.tx + 15, 34]]) + F([[s.tx + 15, 34], [s.tx + 15, 50]]) + F([[s.tx + 15, 50], [s.tx + 23, 52]]) + E([[s.tx + 11, 29], [s.tx + 20, 29]], 4) + E([[s.tx + 19, 56], [s.tx + 33, 50]], 3); };
  I.calfstand = () => E([[22, 18], [42, 18]], 5) + E([[20, 18], [20, 58]], 3) + E([[44, 18], [44, 58]], 3) + H(32, 9) + F([[32, 21], [32, 40]], 8) + F([[29, 40], [29, 53]]) + F([[35, 40], [35, 53]]) + F([[29, 53], [31, 57]], 4) + F([[35, 53], [37, 57]], 4) + arrow(28, 15, 28, 15.1).slice(0, 0);
  I.lateral = () => front() + F([[29, 40], [28, 56]]) + F([[35, 40], [36, 56]]) + F([[28, 21], [14, 22]]) + F([[36, 21], [50, 22]]) + E([[11, 18], [11, 26]], 4.5) + E([[53, 18], [53, 26]], 4.5) + arrow(8, 34, 8, 28) + arrow(56, 34, 56, 28);
  I.curl = () => H(28, 10) + F([[28, 17], [28, 37]], 8) + F([[26, 37], [26, 56]]) + F([[31, 37], [32, 56]]) + F([[28, 21], [31, 31], [40, 22]]) + E([[40, 17], [45, 27]], 4.5) + arrow(46, 34, 48, 24);
  I.tripush = () => stack(54) + H(26, 10) + F([[26, 17], [26, 37]], 8) + F([[24, 37], [24, 56]]) + F([[29, 37], [30, 56]]) + F([[26, 21], [30, 29], [38, 38]]) + E([[34, 40], [42, 40]], 3.5) + E([[38, 40], [47, 2], [54, 2]], 2) + arrow(30, 48, 38, 48).slice(0, 0);
  I.triover = () => stack(54) + H(26, 14) + F([[26, 21], [26, 39]], 8) + F([[24, 39], [24, 56]]) + F([[29, 39], [30, 56]]) + F([[26, 24], [20, 12], [30, 4]]) + E([[30, 4], [54, 4]], 2) + C(30, 4, 3);
  I.crunch = () => { const s = seat(14); return s.eq + H(s.tx + 10, 18) + F([[s.tx, 21], [s.tx + 3, 34]], 7).replace("", "") + F([[s.tx + 2, 36], [s.tx + 16, 38]]) + F([[s.tx + 16, 38], [s.tx + 17, 54]]) + F([[s.tx + 4, 24], [s.tx + 12, 31]]) + E([[s.tx + 12, 24], [s.tx + 12, 36]], 4) + arrow(s.tx + 22, 22, s.tx + 18, 30); };
  I.rotation = () => { const s = seat(18); return s.eq + body(s.tx, 42) + `<path d="M10 14 A22 9 0 0 1 54 14" fill="none" stroke="var(--fig)" stroke-width="1.8" stroke-linecap="round"/><polyline points="49,10 54,14 48,17" fill="none" stroke="var(--fig)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` + F([[s.tx, 21], [s.tx + 10, 26]]); };
  I.hipthrust = () => E([[6, 44], [20, 44]], 5) + E([[8, 46], [8, 58]], 3) + E([[18, 46], [18, 58]], 3) + H(8, 36) + F([[14, 40], [30, 33]], 7) + F([[30, 33], [41, 41]]) + F([[41, 41], [41, 56]]) + E([[24, 27], [36, 27]], 2.5) + C(22, 27, 4) + C(38, 27, 4);
  I.bench = () => E([[6, 46], [46, 46]], 5) + E([[10, 50], [10, 58]], 3) + E([[42, 50], [42, 58]], 3) + H(8, 38) + F([[14, 41], [34, 41]], 7) + F([[34, 41], [44, 43]]) + F([[44, 43], [46, 56]]) + F([[22, 38], [22, 22]]) + E([[10, 18], [38, 18]], 2.5) + C(10, 18, 4) + C(38, 18, 4);
  I.incline = () => E([[8, 52], [32, 30]], 5) + E([[8, 56], [8, 58]], 3) + E([[34, 36], [48, 40]], 4) + E([[40, 42], [40, 58]], 3) + H(35, 24) + F([[29, 33], [16, 47]], 7) + F([[16, 47], [28, 47]]).slice(0, 0) + F([[30, 32], [46, 24]]) + E([[46, 14], [46, 34]], 3.5) + F([[16, 47], [30, 48], [34, 58]]);
  I.pullup = () => E([[12, 6], [52, 6]], 3.5) + H(32, 15) + F([[32, 23], [32, 42]], 8) + F([[26, 24], [22, 14], [22, 6]]) + F([[38, 24], [42, 14], [42, 6]]) + F([[30, 42], [29, 57]]) + F([[34, 42], [35, 57]]);
  I.dips = () => E([[10, 38], [24, 38]], 4) + E([[40, 38], [54, 38]], 4) + E([[17, 40], [17, 58]], 3) + E([[47, 40], [47, 58]], 3) + H(32, 11) + F([[32, 18], [32, 38]], 8) + F([[26, 21], [20, 30], [18, 36]]) + F([[38, 21], [44, 30], [46, 36]]) + F([[30, 38], [27, 50]]) + F([[34, 38], [37, 50]]);
  I.seatdips = () => { const s = seat(12); return s.eq + body(s.tx, 42) + F([[s.tx, 21], [s.tx + 8, 30], [s.tx + 16, 36]]) + E([[s.tx + 12, 34], [s.tx + 22, 34]], 4); };
  I.pushup = () => ground() + H(9, 33) + F([[16, 37], [48, 46]], 7) + F([[48, 46], [54, 56]]) + F([[20, 38], [19, 55]]);
  I.situp = () => ground() + F([[30, 54], [40, 40]]) + F([[40, 40], [48, 54]]) + F([[30, 54], [25, 36]], 7) + H(23, 28) + F([[25, 40], [35, 38]]);
  I.legraise = () => E([[12, 6], [52, 6]], 3.5) + H(26, 14) + F([[26, 21], [26, 36]], 8) + F([[26, 8], [26, 21]], 4) + F([[26, 36], [48, 36]]) + arrow(52, 44, 52, 38);
  I.squat = () => ground() + H(24, 12) + F([[24, 20], [22, 36]], 7) + F([[22, 38], [36, 40]]) + F([[36, 40], [35, 56]]) + F([[26, 24], [40, 24]]) + F([[35, 56], [41, 56]], 4);
  I.squatsmith = () => E([[10, 4], [10, 58]], 2.5) + E([[54, 4], [54, 58]], 2.5) + E([[10, 20], [54, 20]], 2.5) + H(30, 12) + F([[30, 20], [28, 36]], 7) + F([[28, 38], [40, 40]]) + F([[40, 40], [39, 56]]) + F([[39, 56], [45, 56]], 4) + C(14, 20, 3.5) + C(50, 20, 3.5);
  I.deadlift = () => ground() + H(10, 22) + F([[16, 25], [32, 34]], 7) + F([[32, 34], [33, 56]]) + F([[19, 28], [24, 48]]) + E([[16, 50], [36, 50]], 2.5) + C(16, 50, 5.5) + C(36, 50, 5.5);
  I.frontraise = () => H(26, 10) + F([[26, 17], [26, 37]], 8) + F([[24, 37], [24, 56]]) + F([[29, 37], [30, 56]]) + F([[26, 21], [42, 22]]) + E([[43, 17], [43, 27]], 4.5);
  I.shoulderpress = () => { const s = seat(12); return s.eq + body(s.tx, 42) + F([[s.tx, 20], [s.tx + 9, 15], [s.tx + 9, 3]]) + E([[s.tx + 3, 3], [s.tx + 15, 3]], 3.5) + arrow(s.tx + 20, 12, s.tx + 20, 4); };
  I.cablechest = () => stack(54) + H(26, 11) + F([[26, 18], [26, 38]], 8) + F([[24, 38], [24, 56]]) + F([[29, 38], [30, 56]]) + F([[26, 22], [36, 24], [46, 22]]) + E([[46, 22], [54, 22]], 2) + C(46, 22, 3);
  I.physio = () => H(28, 10) + F([[28, 17], [28, 37]], 8) + F([[26, 37], [26, 56]]) + F([[31, 37], [32, 56]]) + F([[28, 22], [29, 32], [40, 32]]) + `<line x1="42" y1="32" x2="56" y2="32" stroke="var(--eq)" stroke-width="2" stroke-dasharray="3 2"/>` + E([[56, 26], [56, 38]], 3);
  I.cablegen = () => E([[46, 6], [46, 58]], 7) + E([[46, 12], [30, 34]], 2) + C(30, 34, 3.5) + H(18, 20) + F([[18, 27], [18, 46]], 8) + F([[16, 46], [16, 58]]) + F([[21, 46], [22, 58]]);
  I.unknown = () => `<rect x="12" y="10" width="40" height="44" rx="8" fill="none" stroke="var(--eq)" stroke-width="3" stroke-dasharray="4 3"/><text x="32" y="43" text-anchor="middle" font-size="30" font-weight="700" fill="var(--fig)" font-family="system-ui,sans-serif">?</text>`;
  I.all = () => [[12, 12], [36, 12], [12, 36], [36, 36]].map(([x, y]) => `<rect x="${x}" y="${y}" width="16" height="16" rx="4" fill="var(--fig)" opacity=".8"/>`).join("");

  // Symbole, einfarbig: Bizeps, schwitzendes Gesicht, Kreuz; Hitze, Sanitaetshelm, Pokal, Stern, Warnung
  const D = (d) => `<path d="${d}" fill="var(--fig)"/>`;
  const L = (d, w = 5) => `<path d="${d}" fill="none" stroke="var(--fig)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const STAR = "M32 6L39.6 23.5L58.6 25.3L44.3 37.9L48.5 56.6L32 46.8L15.5 56.6L19.7 37.9L5.4 25.3L24.4 23.5Z";
  I.rclean = () => D("M19 7C24 3 34 4 36 9C38 14 35 19 30 20L27 21C25 27 25 32 26 36C30 28 39 25 46 29C51 31 54 35 58 37C60 38 61 40 61 42V53C61 56 60 57 57 58C42 61 24 61 12 56C5 52 5 44 8 34C10 26 12 19 14 13C15 10 17 8 19 7Z");
  I.rlimit = () => `<circle cx="29" cy="36" r="22" fill="none" stroke="var(--fig)" stroke-width="5"/>` + L("M16 32L24 27M42 32L34 27", 4.5) + D("M20 38H38C38 41 37 43 35 44V47C35 54 23 54 23 47V44C21 43 20 41 20 38Z") + D("M54 3C58 9 61 12 61 16A7 7 0 0 1 47 16C47 12 50 9 54 3Z");
  I.rfailed = () => F([[14, 14], [50, 50]], 10) + F([[50, 14], [14, 50]], 10);
  I.heat = () => L("M24 37V13A8 8 0 0 1 40 13V37A13 13 0 1 1 24 37Z", 4.5) + H(32, 47, 7) + F([[32, 46], [32, 22]], 5) + F([[49, 14], [55, 14]], 4) + F([[49, 24], [55, 24]], 4);
  I.medic = () => L("M11 43C11 8 53 8 53 43") + F([[5, 46], [59, 46]], 6) + F([[32, 22], [32, 38]], 5.5) + F([[24, 30], [40, 30]], 5.5);
  I.trophy = () => D("M17 7H47V24C47 46 17 46 17 24Z") + L("M17 13H7C7 24 11 29 18 30M47 13H57C57 24 53 29 46 30", 4.5) + F([[32, 38], [32, 50]], 6) + F([[20, 55], [44, 55]], 7);
  I.star = () => D(STAR);
  I.warn = () => L("M32 9L58 54H6Z") + F([[32, 26], [32, 37]], 5.5) + H(32, 46, 3.2);
  // Menue
  I.navtrain = () => E([[8, 14], [56, 14]], 3.5) + E([[13, 6], [13, 22]], 6) + E([[51, 6], [51, 22]], 6) + H(32, 20, 5.5) + F([[32, 31], [32, 42]], 9) + F([[28, 30], [23, 25], [23, 14]]) + F([[36, 30], [41, 25], [41, 14]]) + F([[30, 43], [25, 58]], 5.5) + F([[34, 43], [39, 58]], 5.5);
  I.navhist = () => E([[9, 8], [9, 55], [57, 55]], 4) + F([[18, 44], [29, 32], [38, 38], [53, 17]], 5.5) + H(53, 17, 5.5);
  I.navdata = () => `<path d="M12 15V49C12 60 52 60 52 49V15" fill="none" stroke="var(--eq)" stroke-width="4" stroke-linecap="round"/><path d="M12 32C12 43 52 43 52 32" fill="none" stroke="var(--eq)" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="15" rx="20" ry="8" fill="var(--fig)" stroke="var(--fig)" stroke-width="4"/>`;
  I.navsettings = () => [[14, 42], [32, 20], [50, 38]].map(([y, x]) => E([[8, y], [56, y]], 4) + H(x, y, 7)).join("");

  const MAP = { "01": "chest", "02": "fly", "03": "row", "3A": "row", "4A": "revfly", "5A": "lat", "05": "lat", "06": "shoulderpress", "19": "pullup", "07": "legpress", "08": "abd", "08V": "abd", "09": "add",
    "12": "hyperext", DRAGONFLAG: "dragonflag", "13": "backext", "14": "legext", "14h": "hipthrust", "15": "legcurl", "15A": "legcurllie", "18": "calfseat", "21": "lateral", "22": "curlseat", "24": "crunch", "120": "rotation",
    S1A: "tripush", S1B: "tripush", S1C: "triover", HSgd: "hipthrust", HSsb: "curlseat", HSsd: "seatdips", HSaoc: "crunch", HSscr: "calfstand", HSsp: "shoulderpress", HSlat: "lat", HSillr: "row",
    BENCH: "bench", INCLINE_GUIDED: "incline", PULLUP: "pullup", DIPS: "dips", LEGRAISE: "legraise", PUSHUP: "pushup", BODYSQUAT: "squat", SITUPS: "situp",
    CRUNCH_NEG: "situp", SQUAT_GUIDED: "squatsmith", DEADLIFT: "deadlift", DB_CURL: "curl", BB_CURL: "curl", DB_LATRAISE: "lateral", DB_REVFLY: "revfly",
    DB_FRONTRAISE: "frontraise", CABLE_TRI: "tripush", CABLE_CHEST: "cablechest", CABLE_BI: "curl", CABLE_SHO: "lateral", CABLE_ROW: "row", CABLE_UNSPEC: "cablegen",
    PHYSIO_SHO: "physio" };
  const GROUP_ICON = { Arme: "curl", Schultern: "lateral", Brust: "chest", "Rücken": "lat", Bauch: "crunch", Po: "hipthrust", Beine: "legpress", Alle: "all" };

  function svg(key, size = 48) {
    const f = I[key] || I.unknown;
    return `<svg class="pic" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${f()}</svg>`;
  }
  window.PIC = { svg, STAR, keyOf: (code) => MAP[code] || "unknown", groupKey: (g) => GROUP_ICON[g] || "all", all: Object.keys(I) };
})();
