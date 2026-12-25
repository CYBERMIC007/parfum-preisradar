/* Parfum Preisradar: persönliche Oberfläche für den Price Radar.
   Diese Datei enthält keine Daten und keine Schlüssel. Beides kommt erst über
   den persönlichen Link (#z=…) und wird nur an Google übertragen, nie an GitHub. */
"use strict";

const VERSION = "1.2.0-beta.1";
const $ = (s, w) => (w || document).querySelector(s);
const e = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const link = (u) => (/^https?:\/\//.test(u || "") || (demo && /^data:image\/svg/.test(u || "")) ? e(u) : "");

/* ---------- Speicher ---------- */
let demo = false;                          // Vorschau mit erfundenen Beispieldaten: speichert und sendet nichts
const lager = {
  lesen(k, sonst) { try { const v = localStorage.getItem("pp." + k); return v == null ? sonst : JSON.parse(v); } catch (x) { return sonst; } },
  schreiben(k, v) { if (demo) return; try { v == null ? localStorage.removeItem("pp." + k) : localStorage.setItem("pp." + k, JSON.stringify(v)); } catch (x) { /* Speicher voll oder gesperrt: geht auch ohne */ } },
};

/* ---------- Zustand ---------- */
let zugang = null;                         // { id, k } aus dem persönlichen Link
let D = lager.lesen("daten", null);        // letztes Datenpaket
let netz = lager.lesen("netz", { befehle: [], mac: 0, jetzt: 0, geholt: 0 });
let offen = lager.lesen("offen", []);      // Änderungen, die Google noch nicht hat
let verlaufShop = "";                      // hervorgehobener Shop im Vergleich
let seite = "heute", blattInhalt = null, netzFehler = "";
const filter = { duefte: "alle", sort: "marke", suche: "", neu: "n", shop: "alle", mehr: 1 };
const rollen = {};                         // Scrollstand je Bereich

/* ---------- Formate ---------- */
const euro = (v) => (v == null ? "" : v.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "\u202f€");
const zahl = (n) => Number(n || 0).toLocaleString("de-AT");
const TAG = 86400000;
const ausTag = (t) => new Date(t * TAG + TAG / 2);            // Mittag: unabhängig von der Zeitzone
const ausIso = (s) => new Date(s + "T12:00:00");
const tagNr = (d) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / TAG);
const datum = (d, jahr) => d.toLocaleDateString("de-AT", { day: "numeric", month: "long", year: jahr || d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
const datumKurz = (d) => d.toLocaleDateString("de-AT", { day: "numeric", month: "numeric" });
const wochentag = (d) => d.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
const uhr = (ms) => new Date(ms).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
function wann(ms) {
  const t = tagNr(new Date()) - tagNr(new Date(ms));
  return t === 0 ? uhr(ms) : t === 1 ? "gestern, " + uhr(ms) : datumKurz(new Date(ms)) + ", " + uhr(ms);
}
/* "08.12.2026 07:48:10" vom Mac */
function macZeit(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})/.exec(s || "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null;
}
const FAMILIEN = { orientalisch: "orientalisch", holzig: "holzig", zitrus: "zitrus", fruchtig: "fruchtig", blumig: "blumig", "süß": "suess",
  "würzig": "wuerzig", chypre: "chypre", frisch: "frisch", "kräuterduft": "kraeuter", rein: "rein" };
const FAMILIE_NAME = { zitrus: "Zitrus", chypre: "Chypre", "kräuterduft": "Kräuter" };
const ton = (f) => (FAMILIEN[f] ? " f-" + FAMILIEN[f] : "");
const familie = (f) => (f ? e(FAMILIE_NAME[f] || f[0].toUpperCase() + f.slice(1)) : "");

/* ---------- Symbole, eigens gezeichnet ---------- */
const FLAKON = '<path d="M9.6 2.5h4.8v3.6H9.6zM10.6 6.1v2.1M13.4 6.1v2.1M7.4 8.2h9.2l1.6 2v9.6a1.7 1.7 0 0 1-1.7 1.7h-9a1.7 1.7 0 0 1-1.7-1.7v-9.6z"/>';
const S = {
  heute: '<path d="M12 5.6C10 4.2 7 3.8 3.4 4.2v14.6c3.6-.4 6.6 0 8.600 1.400 2-1.400 5-1.800 8.600-1.400V4.200C17 3.800 14 4.200 12 5.600zM12 5.600v14.600"/>',
  duefte: FLAKON + '<path d="M5.8 13.6c2.1-1 4.100 1 6.200.1 2.100-.9 4.100 0 6.200-.1"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  neu: '<path d="M4.500 11h7v8.800a1.700 1.700 0 0 1-1.700 1.700H6.200a1.700 1.700 0 0 1-1.700-1.700zM6 11V8h4v3M6.600 8V4.500h4.900v2M15 5.500h.01M18 3.500h.01M18 7.500h.01M21 5.500h.01M21 1.800h.01M21 9.200h.01"/>',
  steuerung: '<circle cx="12" cy="12.500" r="6.200"/><path d="M12 12.500 9.300 8.900M12 2.500v1.200M4.900 5.400l.9.900M19.100 5.400l-.9.900M2 12.500h1.200M20.800 12.500H22"/>',
  lupe: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',
  zu: '<path d="M5 5l14 14M19 5 5 19"/>',
  haken: '<path d="m4.500 12.500 5 5 10-11"/>',
  raus: '<path d="M8 4H4v16h16v-4M13 4h7v7M20 4 10.500 13.500"/>',
  flakon: FLAKON,
};
const sym = (n, k) => `<svg class="s${k ? " " + k : ""}" viewBox="0 0 24 24" aria-hidden="true">${S[n]}</svg>`;

/* ---------- Ansicht hell / dunkel ---------- */
function ansichtSetzen(a) {
  if (a === "hell" || a === "dunkel") document.documentElement.dataset.ansicht = a; else delete document.documentElement.dataset.ansicht;
  randfarbe();
}
function randfarbe() {
  // Farbe hinter der Uhrzeit des iPhones = Farbe der obersten Fläche
  const oben = blattInhalt ? $("#blatt .gross") || $("#blatt .flaeche") : $("#seite .titel") || $("#seite > *") || document.body;
  let f = oben ? getComputedStyle(oben).backgroundColor : "";
  if (!f || f === "rgba(0, 0, 0, 0)" || f === "transparent") f = getComputedStyle(document.body).backgroundColor;
  $('meta[name="theme-color"]').content = f;
}

/* ---------- Änderungen, die noch unterwegs sind ---------- */
function unterwegs() {
  const da = new Set(netz.befehle.map((b) => b.id));
  return netz.befehle.filter((b) => b.status === "wartet" || b.status === "läuft")
    .map((b) => ({ id: b.id, t: b.t, art: b.art, d: angaben(b.daten), status: b.status, meldung: b.meldung }))
    .concat(offen.filter((b) => !da.has(b.id)).map((b) => ({ id: b.id, t: b.t, art: b.art, d: b.daten, status: "wartet" })))
    .sort((a, b) => a.t - b.t);
}
function angaben(t) { try { return JSON.parse(t) || {}; } catch (x) { return {}; } }

/* Produktliste, wie sie nach allen wartenden Änderungen aussieht */
function produkte() {
  if (!D) return [];
  const l = D.produkte.map((p, i) => Object.assign({ i }, p));
  unterwegs().forEach((b) => {
    const p = l.find((x) => x.u === b.d.url);
    if (b.art === "loeschen" && p) { p.wartet = "Wird entfernt"; p.geht = true; }
    if (b.art === "pausieren" && p) { p.x = b.d.an ? "pausiert" : "aktiv"; p.wartet = b.d.an ? "Wird pausiert" : "Wird fortgesetzt"; }
    if (b.art === "abrufen" && p) p.wartet = "Preis wird geholt";
    if (b.art === "aendern" && p) {
      if ("ziel" in b.d) p.z = b.d.ziel;
      if ("ref" in b.d) p.ref = b.d.ref;
      p.sw = p.z != null ? p.z : p.ref;
      p.al = p.p != null && p.sw != null && p.p < p.sw;
      p.wartet = "Wird gespeichert";
    }
    if (b.art === "hinzufuegen") {
      if (p) p.wartet = "Preis wird geholt";
      else l.push({ i: -1, u: b.d.url, s: shopAus(b.d.url), m: b.d.marke || "", n: b.d.name || "Neuer Duft", g: b.d.zusatz || "", p: null, v: [], b: b.d.bild || "", f: b.d.familie || "",
        z: b.d.ziel == null ? null : b.d.ziel, ref: b.d.ref == null ? null : b.d.ref, x: "neu", vg: null, wartet: "Wird aufgenommen" });
    }
  });
  return l;
}
function shopAus(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (x) { return ""; } }
const kern = (u) => String(u || "").split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
const lieferbar = (p) => p.p != null;
const istDuft = (p) => !!p.g;

/* ---------- Auswertung eines Preisverlaufs ---------- */
function lage(p) {
  const v = p.v || [], r = { tief: null, hoch: null, seit: null, zuletztTiefer: null, erster: null, vorher: null };
  if (!v.length) return r;
  r.erster = v[0][0];
  v.forEach(([t, x]) => {
    if (x == null) return;
    if (r.tief == null || x < r.tief[1]) r.tief = [t, x];
    if (r.hoch == null || x > r.hoch[1]) r.hoch = [t, x];
  });
  if (p.p == null) return r;
  let i = v.length - 1;
  while (i > 0 && v[i - 1][1] === p.p) i--;
  r.seit = v[i][0];
  for (let j = i - 1; j >= 0; j--) if (v[j][1] != null) { r.vorher = v[j][1]; r.vorherBis = v[j + 1][0] - 1; break; }
  for (let j = i - 1; j >= 0; j--) if (v[j][1] != null && v[j][1] <= p.p + 0.004) { r.zuletztTiefer = v[j + 1][0] - 1; break; }
  return r;
}
function heuteNr() { return D ? tagNr(ausIso(D.stand.slice(0, 10))) : tagNr(new Date()); }

/* ---------- Kaufen oder warten? Die Ampel rechnet der Mac (empfehlung.py), hier wird sie nur in Worte gefasst ---------- */
const AMPEL = {
  kaufen: ["Kaufen", "Jetzt kaufen"], gut: ["Guter Preis", "Guter Preis"], ruhig: ["Stabil", "Warten bringt wenig"], normal: ["Üblich", "Üblicher Preis"],
  warten: ["Warten", "Lieber warten"], frueh: ["Zu früh", "Noch zu früh für einen Rat"],
};
const ampel = (p) => (p.em && AMPEL[p.em.a] && p.x !== "pausiert" && p.p != null ? p.em.a : "");
function ampelGruende(p) {
  const t = (p.em.g || []).map(([k, a, b]) => ({
    ziel: () => `Dein Zielpreis von <b>${euro(a)}</b> ist erreicht.`,
    tief: () => `Er war in <b>${a} Tagen</b> Beobachtung noch nie billiger.`,
    ueblich: () => `Er kostet <b>${Math.abs(a)}\u202f% ${a < 0 ? "weniger" : "mehr"}</b> als sonst. Üblich sind ${euro(b)}.`,
    faellt: () => `Auf diesem Preis stand er schon ${b} Mal. <b>${a === b ? "Jedes Mal" : a + " Mal"}</b> wurde er binnen 30 Tagen mindestens 5\u202f% billiger.`,
    ruhig: () => "Der Preis hat sich in den letzten 90 Tagen kaum bewegt.",
    frueh: () => `Ich beobachte ihn erst seit ${a === 1 ? "einem Tag" : a + " Tagen"}. Nach zwei Wochen kommt hier ein Rat.`,
  }[k] || (() => ""))()).filter(Boolean);
  if (p.em.w) t.push(`Bei <b>${e(p.em.w[0])}</b> kostet er samt Versand ${euro(p.em.w[1])}, das sind <b>${euro(p.em.w[2])}</b> weniger.`);
  return t;
}
/* Trefferquote des Rats aus der eigenen Preisgeschichte, erst ab 10 Fällen */
function ampelBilanz(a) {
  const r = D.rueckblick && D.rueckblick[a];
  if (!r || r[0] < 10) return "";
  const q = Math.round((100 * r[1]) / r[0]);
  if (a === "warten") return `Bisher gab es diesen Rat bei deinen Düften ${r[0]} Mal. In ${q}\u202f% der Fälle wurde es binnen 30 Tagen mindestens 5\u202f% billiger.`;
  if (a === "kaufen" || a === "gut") return `Bisher gab es diesen Rat bei deinen Düften ${r[0]} Mal. In ${100 - q}\u202f% der Fälle wurde es danach nicht mehr spürbar billiger.`;
  return "";
}
function ampelBlock(p) {
  const a = ampel(p);
  if (!a) return "";
  // Die Trefferquote gilt für den Rat aus dem Verlauf, nicht für einen erreichten Zielpreis
  const b = (p.em.g || []).some((g) => g[0] === "ziel") ? "" : ampelBilanz(a);
  const titel = p.em.w && /^(kaufen|gut)$/.test(a) ? "Kaufen, aber woanders" : AMPEL[a][1];
  return `<div class="rat ${a}"><h2>${titel}</h2><ul>${ampelGruende(p).map((x) => `<li>${x}</li>`).join("")}</ul>${b ? `<p class="klein">${b}</p>` : ""}</div>`;
}

/* Ein Satz, der erklärt, warum der Preis gut ist (oder nicht) */
function urteil(p, fett) {
  const b = (t) => (fett ? "<b>" + t + "</b>" : t);
  if (p.p == null) return p.x === "neu" ? "Der erste Preis wird geholt, sobald dein MacBook erreichbar ist." : "Zurzeit nicht lieferbar.";
  const l = lage(p), h = heuteNr(), s = [];
  const beobachtet = h - l.erster;
  if (beobachtet >= 7) {
    if (l.zuletztTiefer == null && l.hoch[1] > p.p + 0.004) s.push("Der " + b("niedrigste Preis") + ", seit du ihn am " + datum(ausTag(l.erster)) + " aufgenommen hast.");
    else if (l.zuletztTiefer != null && h - l.zuletztTiefer >= 7 && l.hoch[1] > p.p + 0.004) s.push("So günstig wie zuletzt am " + b(datum(ausTag(l.zuletztTiefer))) + ".");
  }
  if (p.sw != null) {
    const d = p.p - p.sw, was = p.z != null ? "Zielpreis" : "Referenzpreis";
    if (d < -0.004) s.push(b(euro(-d)) + " unter deinem " + was + ".");
    else if (d > 0.004) s.push("Noch " + b(euro(d)) + " bis zu deinem " + was + ".");
    else s.push("Genau dein " + was + ".");
  }
  return s.join(" ");
}
function titelWahl(l) {
  const h = heuteNr();
  return l.filter((p) => p.al && lieferbar(p) && istDuft(p) && p.b && p.x !== "pausiert" && !p.geht).map((p) => {
    const x = lage(p), frisch = h - x.seit <= 2 && x.vorher != null && x.vorher > p.p;
    const ruhe = x.zuletztTiefer == null ? h - x.erster : h - x.zuletztTiefer;
    return { p, w: (ampel(p) === "kaufen" ? 3 : 0) + (frisch ? 2 : 0) + Math.min(ruhe / 45, 2) + (1 - p.p / p.sw) * 3 + (p.f ? 1.2 : 0) };
  }).sort((a, b) => b.w - a.w).map((x) => x.p);
}

/* ---------- Bausteine ---------- */
function bild(u, faul) {
  const nah = /data\.parfum-zentrum\.de/.test(u) ? ' class="nah"' : /\/0907\/5507\/2380\//.test(u) ? ' class="naeher"' : "";
  return link(u) ? `<img src="${link(u)}" alt=""${nah} decoding="async"${faul ? ' loading="lazy"' : ""}>` : `<span class="ersatz">${sym("flakon")}</span>`;
}
function spanne(p) {
  const l = lage(p);
  if (!l.tief || p.p == null) return "";
  let a = Math.min(l.tief[1], p.sw != null ? p.sw : 1e9), z = Math.max(l.hoch[1], p.sw != null ? p.sw : 0);
  if (z - a < 0.01) { a -= 1; z += 1; }
  const x = (v) => (4 + ((v - a) / (z - a)) * 66).toFixed(1);
  return `<svg class="spanne${p.al ? " gut" : ""}" viewBox="0 0 74 12" aria-hidden="true"><line x1="1" x2="73" y1="6" y2="6"/>` +
    (p.sw != null ? `<line class="schwelle" x1="${x(p.sw)}" x2="${x(p.sw)}" y1="1" y2="11"/>` : "") + `<circle cx="${x(p.p)}" cy="6" r="3.600"/></svg>`;
}
function zeile(p, mitMarke) {
  const ruht = p.x === "pausiert" || p.p == null || p.geht;
  const unter = p.wartet ? `<span class="wartet">${e(p.wartet)}</span>` : (/^(kaufen|warten|gut)$/.test(ampel(p)) ? `<span class="marker ${ampel(p)}">${AMPEL[ampel(p)][0]}</span>` : "") + e(p.s);
  return `<button class="zeile${ruht ? " ruht" : ""}" data-tu="duft" data-u="${e(p.u)}"><span class="tafel${ton(p.f)}">${bild(p.b, 1)}</span>
    <span class="mitte">${mitMarke && p.m ? `<span class="unter">${e(p.m)}</span>` : ""}<span class="name">${e(p.n)}</span><span class="unter">${unter}</span></span>
    <span class="rechts">${p.x === "pausiert" ? '<span class="weg">pausiert</span>' : p.p == null ? `<span class="weg">${p.x === "neu" || p.x === "wartet_auf_ersten_scan" ? "noch kein Preis" : "nicht lieferbar"}</span>` : `<span class="ziffer">${euro(p.p)}</span>${spanne(p)}`}</span></button>`;
}
function stueck(n, i, drauf, breit) {
  return `<button class="stueck${breit ? " breit" : ""}" data-tu="neuheit" data-i="${i}"><span class="tafel${ton(n.f)}" >${bild(n.b, 1)}${drauf ? sym("haken", "auf-liste") : ""}</span>
    <span class="marke leise">${e(n.m) || (breit ? "" : "\u00a0")}</span><span class="name">${e(n.n)}</span>
    <span class="preis"><span class="ziffer">${euro(n.p)}</span>${n.da === false ? "" : n.a === "g" && n.pc ? `<span class="alt">${Math.round(n.pc)}\u202f%</span>` : n.st && n.st > n.p ? `<s>${euro(n.st)}</s>` : ""}</span>
    <span class="shop">${e(n.s)}${n.da === false ? ", nicht lieferbar" : ""}</span></button>`;
}
const block = (html) => html.replace(/<span class="(marke|name|preis|shop|unter|mitte|rechts|tafel|weg)/g, '<span class="b $1');

/* ---------- Seite: Heute ---------- */
function seiteHeute() {
  const l = produkte(), gut = titelWahl(l), t = gut[0], h = ausIso(D.stand.slice(0, 10));
  const kopf = `<div class="kopf">Parfum Preisradar</div><div class="nummer">${demo ? "<span><b>Vorschau mit erfundenen Daten</b></span>" : `<span>Nr. ${D.ausgabe}</span>`}<span>${h.toLocaleDateString("de-AT", { weekday: "long" })}</span><span>${datum(h)}</span></div>`;
  let html;
  if (t) {
    html = `<button class="titel tafel${ton(t.f)}" data-tu="duft" data-u="${e(t.u)}">${kopf}<span class="b bild">${bild(t.b)}</span>
      <span class="b unter"><span class="b marke">${e(t.m)}</span><span class="b name">${e(t.n)}</span><span class="ziffer">${euro(t.p)}</span>
      <span class="b grund">${urteil(t)} Bei ${e(t.s)}.</span></span></button>`;
  } else {
    const n = D.neu.findIndex((x) => x.a === "n" && x.b && x.da !== false);
    const x = D.neu[n];
    html = x ? `<button class="titel tafel${ton(x.f)}" data-tu="neuheit" data-i="${n}">${kopf}<span class="b bild">${bild(x.b)}</span>
      <span class="b unter"><span class="b marke">${e(x.m)}</span><span class="b name">${e(x.n)}</span><span class="ziffer">${euro(x.p)}</span>
      <span class="b grund">Neu bei ${e(x.s)}. Von deiner Liste ist heute kein Duft günstig genug für einen Alarm.</span></span></button>`
      : `<div class="titel tafel">${kopf}<p class="grund">Von deiner Liste ist heute kein Duft günstig genug für einen Alarm.</p></div>`;
  }
  const zahlen = ["kaufen", "gut", "warten"].map((k) => [k, l.filter((p) => !p.geht && ampel(p) === k).length]);
  if (zahlen.some((z) => z[1])) {
    html += `<section><h2>Kaufen oder warten</h2><div class="dreier">${zahlen.map(([k, n]) => `<button class="${k}" data-tu="ampel" data-w="${k}"><span class="b ziffer">${n}</span>${AMPEL[k][0]}</button>`).join("")}</div></section>`;
  }
  // Derselbe Duft in zwei Shops: nur das bessere Angebot zeigen
  const gesehen = new Set(t ? [t.m + t.n] : []), weitere = [];
  gut.slice(1).sort((a, b) => a.p / a.sw - b.p / b.sw).forEach((p) => { if (!gesehen.has(p.m + p.n)) { gesehen.add(p.m + p.n); weitere.push(p); } });
  if (weitere.length) {
    html += `<section><h2>Auch gerade günstig</h2><div>${weitere.slice(0, 6).map((p) => zeile(p, 1)).join("")}</div>
      ${weitere.length > 6 ? `<button class="mehr" data-tu="guenstig">Alle ${l.filter((p) => p.al && p.x !== "pausiert").length} anzeigen</button>` : ""}</section>`;
  }
  const neue = D.neu.map((n, i) => [n, i]).filter(([n]) => n.a === "n" && n.b && n.da !== false).slice(0, 12), auf = new Set(l.map((p) => kern(p.u)));
  if (neue.length) {
    html += `<section><div class="kopfzeile"><h2>Neu in den Shops</h2><button class="mehr" data-tu="seite" data-s="neu">Alle</button></div>
      <div class="streifen">${neue.map(([n, i]) => stueck(n, i, auf.has(kern(n.u)))).join("")}</div></section>`;
  }
  html += `<section><h2>Der letzte Scan</h2><p class="absatz">${laufText()}</p></section>`;
  return html;
}
function laufText() {
  const L = D.lauf && D.lauf.letzter_lauf;
  if (!L || !L.start) return "Der erste Scan mit dieser App steht noch aus.";
  const s = macZeit(L.ende || L.start), tage = tagNr(new Date()) - tagNr(s);
  const wannText = tage === 0 ? "Heute" : tage === 1 ? "Gestern" : "Am " + datum(s);
  let t = `${wannText} um <b>${uhr(s.getTime())}</b> wurden <b>${L.produkte}</b> Produkte geprüft.`;
  t += ` ${L.alerts} ${L.alerts === 1 ? "war" : "waren"} günstig genug für einen Alarm, ${L.nicht_verfuegbar} ${L.nicht_verfuegbar === 1 ? "war" : "waren"} nicht lieferbar.`;
  if (L.fehler) t += ` ${L.fehler === 1 ? "Eine Seite war" : L.fehler + " Seiten waren"} nicht lesbar.`;
  const k = D.shops.reduce((n, x) => n + Number(x.produkte || 0), 0);
  if (k) t += ` Dazu kommen ${zahl(k)} Artikel aus ${D.shops.length} Shop-Katalogen.`;
  return t;
}

/* ---------- Seite: Meine Düfte ---------- */
const DUFT_FILTER = {
  alle: ["Alle", (p) => !p.geht],
  kaufen: ["Kaufen", (p) => ampel(p) === "kaufen" && !p.geht],
  gutpreis: ["Guter Preis", (p) => ampel(p) === "gut" && !p.geht],
  warten: ["Warten", (p) => ampel(p) === "warten" && !p.geht],
  gut: ["Unter Alarmpreis", (p) => p.al && p.x !== "pausiert"],
  fern: ["Noch zu teuer", (p) => p.p != null && !p.al && p.x !== "pausiert"],
  weg: ["Nicht lieferbar", (p) => p.p == null && p.x !== "pausiert"],
  pause: ["Pausiert", (p) => p.x === "pausiert"],
};
function seiteDuefte() {
  const l = produkte();
  const reiter = Object.entries(DUFT_FILTER).map(([k, [name, f]]) => [k, name, l.filter(f).length]).filter(([k, , n]) => n || k === "alle" || k === filter.duefte);
  return `<header class="seitenkopf"><h1>Meine Düfte</h1></header>
    <label class="suche">${sym("lupe")}<input id="suche" type="search" placeholder="Duft, Marke oder Shop" aria-label="Duft, Marke oder Shop suchen" autocomplete="off" value="${e(filter.suche)}"></label>
    <div class="reiter">${reiter.map(([k, n, z]) => `<button data-tu="filter" data-k="duefte" data-w="${k}" aria-pressed="${filter.duefte === k}">${n}<small>${z}</small></button>`).join("")}</div>
    <div class="reiter zweit">${[["marke", "Nach Marke"], ["ersparnis", "Nach Ersparnis"], ["bewegt", "Zuletzt bewegt"]].map(([k, n]) => `<button data-tu="filter" data-k="sort" data-w="${k}" aria-pressed="${filter.sort === k}">${n}</button>`).join("")}</div>
    <div class="liste" id="liste">${duefteListe(l)}</div>${legende(l)}`;
}
function duefteListe(alle) {
  const q = filter.suche.trim().toLowerCase();
  let l = (alle || produkte()).filter(DUFT_FILTER[filter.duefte][1]).filter((p) => !q || q.split(/\s+/).every((w) => (p.m + " " + p.n + " " + p.s + " " + p.f).toLowerCase().includes(w)));
  if (!l.length) return `<div class="leer"><h2>${q ? "Nichts gefunden" : "Hier ist nichts"}</h2><p class="leise">${q ? "Versuch es mit der Marke oder nur einem Teil des Namens." : "In dieser Auswahl steht gerade kein Duft."}</p></div>`;
  const abc = (a, b) => (a.m || "\uffff").localeCompare(b.m || "\uffff", "de") || a.n.localeCompare(b.n, "de") || (a.p || 1e9) - (b.p || 1e9);
  if (filter.sort === "ersparnis") {
    const w = (p) => (p.p == null || p.sw == null ? 9 : p.p / p.sw);
    return l.sort((a, b) => w(a) - w(b) || abc(a, b)).map((p) => zeile(p, 1)).join("");
  }
  if (filter.sort === "bewegt") {
    const w = (p) => { const x = lage(p); return x.seit == null ? (p.v.length ? p.v[p.v.length - 1][0] - 400 : 0) : x.vorher == null ? x.seit - 200 : x.seit; };
    return l.sort((a, b) => w(b) - w(a) || abc(a, b)).map((p) => zeile(p, 1)).join("");
  }
  let marke = null;
  return l.sort(abc).map((p) => {
    const m = p.m || "Weitere", k = m !== marke ? `<h3 class="marke-kopf leise">${e(m)}</h3>` : "";
    marke = m;
    return k + zeile(p);
  }).join("");
}
function legende(l) {
  const da = Object.keys(FAMILIEN).filter((f) => l.some((p) => p.f === f));
  return da.length ? `<section><h2>Was die Farben sagen</h2><p class="klein">Die Farbe hinter dem Flakon ist die Duftfamilie, wie Brasty sie angibt. Flieder heißt: dort keine Angabe.</p>
    <div class="farben">${da.map((f) => `<span class="tafel${ton(f)}">${familie(f)}</span>`).join("")}<span class="tafel">Ohne Angabe</span></div></section>` : "";
}

/* ---------- Seite: Neuheiten ---------- */
function seiteNeu() {
  const arten = [["n", "Neu"], ["w", "Wieder da"], ["g", "Reduziert"]];
  const auf = new Set(produkte().map((p) => kern(p.u)));
  const art = D.neu.map((n, i) => [n, i]).filter(([n]) => n.a === filter.neu);
  const shops = [...new Set(art.map(([n]) => n.s))].sort();
  if (filter.shop !== "alle" && !shops.includes(filter.shop)) filter.shop = "alle";
  const l = art.filter(([n]) => filter.shop === "alle" || n.s === filter.shop), zeige = l.slice(0, 60 * filter.mehr);
  let inhalt = "";
  if (!l.length) inhalt = '<div class="leer"><h2>Zurzeit nichts</h2><p class="leise">Der nächste Lauf prüft die Shops morgen früh wieder.</p></div>';
  else if (filter.neu === "g") inhalt = `<div class="raster">${zeige.map(([n, i]) => stueck(n, i, auf.has(kern(n.u)))).join("")}</div>`;
  else {
    const tage = new Map();
    zeige.forEach((x) => { if (!tage.has(x[0].d)) tage.set(x[0].d, []); tage.get(x[0].d).push(x); });
    tage.forEach((v, d) => { inhalt += `<h3 class="datum">${wochentag(ausIso(d))}</h3><div class="raster">${v.map(([n, i], nr) => stueck(n, i, auf.has(kern(n.u)), nr === 0 && v.length % 2)).join("")}</div>`; });
  }
  const text = { n: "Alle neuen Düfte der letzten 30 Tage.", w: "Düfte, die zuletzt ausverkauft waren.", g: "Die stärksten Preissenkungen der letzten sieben Tage." }[filter.neu];
  return `<header class="seitenkopf"><h1>Neuheiten</h1><p class="leise">${text}</p></header>
    <div class="reiter">${arten.map(([k, n]) => `<button data-tu="filter" data-k="neu" data-w="${k}" aria-pressed="${filter.neu === k}">${n}<small>${D.neu.filter((x) => x.a === k).length}</small></button>`).join("")}</div>
    ${shops.length > 1 ? `<div class="reiter zweit">${["alle"].concat(shops).map((k) => `<button data-tu="filter" data-k="shop" data-w="${e(k)}" aria-pressed="${filter.shop === k}">${k === "alle" ? "Alle Shops" : e(k)}</button>`).join("")}</div>` : ""}
    <section class="neuliste">${inhalt}${l.length > zeige.length ? '<button class="mehr" data-tu="mehr">Weitere anzeigen</button>' : ""}</section>`;
}

/* ---------- Seite: Steuerung ---------- */
const PUSH = [["uebersicht", "Eine Nachricht am Tag", "Alles Wichtige gesammelt am Morgen. Einzeln kommt nur ein neu erreichter Zielpreis oder ein neuer Tiefstpreis."], ["preisalarm", "Preisalarm", "Ein Duft von deiner Liste fällt unter deinen Ziel- oder Referenzpreis."], ["neu", "Neue Düfte", "Ein Shop nimmt einen neuen Duft auf."],
  ["wieder", "Wieder lieferbar", "Ein ausverkaufter Duft ist in einem der Shops zurück."], ["gesunken", "Preissenkungen in den Shops", ""],
  ["bestaetigung", "Tägliche Bestätigung", "Kurze Nachricht, wenn es nichts Neues gibt."]];
let neueZeit = "";
/* Ein Shop ist entweder ein ganzer Katalog (Neuheiten) oder einer der Suche. */
const shopAn = (x, n) => (n in x.shops ? x.shops[n] : !!((x.suche || {})[n] || {}).an);
function shopSchalten(x, n, an) {
  if (n in x.shops) x.shops[n] = an;
  else if (x.suche && x.suche[n]) x.suche[n].an = an;
}
function einstellung() {
  const x = JSON.parse(JSON.stringify(D.einst));
  unterwegs().forEach((b) => {
    if (b.art === "push" && b.d.was in x.push) x.push[b.d.was] = b.d.an;
    if (b.art === "shop") shopSchalten(x, b.d.name, b.d.an);
    if (b.art === "scanzeit") x.scan_zeit = b.d.zeit;
  });
  return x;
}
function schalter(tu, w, an, name, text) {
  return `<button class="schalter" role="switch" aria-checked="${!!an}" data-tu="${tu}" data-w="${e(w)}"><span>${e(name)}${text ? `<small>${e(text)}</small>` : ""}</span><i></i></button>`;
}
function macText() {
  if (netzFehler) return ["", netzFehler];
  if (!netz.mac) return ["", "Dein MacBook hat sich noch nicht gemeldet."];
  const alt = netz.jetzt - netz.mac + (Date.now() - netz.geholt);
  return alt < 4 * 60000 ? ["da", "Dein MacBook ist erreichbar. Änderungen gelten in weniger als einer Minute."]
    : ["", `Dein MacBook war zuletzt ${tagNr(new Date()) === tagNr(new Date(netz.mac)) ? "um " + uhr(netz.mac) : "am " + datum(new Date(netz.mac)) + " um " + uhr(netz.mac)} erreichbar. Änderungen warten, bis es aufwacht.`];
}
const BEFEHL_NAME = { hinzufuegen: "Duft aufnehmen", aendern: "Preise ändern", pausieren: "Pausieren", loeschen: "Entfernen", abrufen: "Preis holen", scan: "Scan", scanzeit: "Uhrzeit", push: "Mitteilungen", shop: "Shop" };
function befehlName(b) {
  const d = angaben(b.daten), p = d.url && D && D.produkte.find((x) => x.u === d.url);
  if (b.art === "pausieren" && !d.an) return "Fortsetzen: " + (p ? p.n : shopAus(d.url));
  if (b.art === "push") return (PUSH.find((x) => x[0] === d.was) || [0, "Mitteilungen"])[1];
  if (b.art === "shop") return d.name;
  if (b.art === "scanzeit") return "Uhrzeit " + d.zeit;
  return BEFEHL_NAME[b.art] + (d.url ? ": " + (p ? p.n : d.name || shopAus(d.url)) : "");
}
function seiteSteuerung() {
  const x = einstellung(), [kl, text] = macText(), scan = unterwegs().find((b) => b.art === "scan"), zeit = neueZeit || x.scan_zeit || "07:45";
  const protokoll = offen.filter((b) => !netz.befehle.some((n) => n.id === b.id)).map((b) => ({ art: b.art, daten: JSON.stringify(b.daten), status: "wartet", t: b.t, meldung: "Noch nicht übertragen." })).concat(netz.befehle).slice(0, 12);
  return `<div class="studio"><header class="seitenkopf"><h1>Steuerung</h1></header>
    <div class="uhr"><label><span class="ziffer">${e(zeit)}</span><input id="zeit" type="time" value="${e(zeit)}" aria-label="Uhrzeit des täglichen Scans ändern"></label>
      <div class="dazu"><span>Täglicher Scan</span><span class="leise">Zum Ändern antippen</span></div>
      ${neueZeit && neueZeit !== x.scan_zeit ? `<p class="zeitknopf"><button class="knopf signal" data-tu="zeit">Auf ${e(neueZeit)} Uhr umstellen</button></p>` : ""}
      <p class="zustand ${kl}"><i></i><span>${e(text)}</span></p></div>
    <section><button class="knopf" data-tu="scan"${scan ? " disabled" : ""}>${scan ? (scan.status === "läuft" ? "Scan läuft" : "Scan wartet auf dein MacBook") : "Jetzt alle Preise prüfen"}</button>
      <p class="klein unterknopf">Dauert rund drei Minuten und schickt Preisalarme wie am Morgen.</p></section>
    <section><h2>Mitteilungen</h2><div>${PUSH.filter(([k]) => k in x.push && !(x.push.uebersicht && /^(wieder|gesunken|bestaetigung)$/.test(k))).map(([k, n, t]) => schalter("push", k, x.push[k], n, t || `Ein Duft wird um mindestens ${x.gesunken_ab}\u202f% billiger.`)).join("")}</div></section>
    <section><h2>Shops für Neuheiten</h2><div>${Object.entries(x.shops).map(([n, an]) => { const s = D.shops.find((y) => y.shop === n) || {}; return schalter("shop", n, an, n, s.produkte ? `${zahl(s.duft)} Düfte, zuletzt gelesen am ${String(s.lauf).replace(/^(\d\d)\.(\d\d)\.\d{4} (\d\d:\d\d).*$/, "$1.$2. um $3")}` : ""); }).join("")}</div></section>
    ${Object.keys(x.suche || {}).length ? `<section><h2>Shops für den Preisvergleich</h2><p class="klein unterkopf">Hier wird jeder deiner Düfte zusätzlich gesucht, auch gleich nach dem Aufnehmen. Alle geprüft und mit Versand nach Österreich.</p><div>${Object.entries(x.suche).map(([n, s]) => schalter("shop", n, s.an, n, s.t)).join("")}</div></section>` : ""}
    ${protokoll.length ? `<section class="protokoll"><h2>Letzte Änderungen</h2><ul>${protokoll.map((b) => `<li class="${b.status === "fehler" ? "f" : ""}"><span>${e(befehlName(b))}</span><time>${wann(b.t)}</time><small>${b.status === "wartet" ? (b.meldung ? e(b.meldung) : "Wartet auf dein MacBook.") : e(b.meldung) || (b.status === "läuft" ? "Läuft gerade." : "")}</small></li>`).join("")}</ul></section>` : ""}
    <section><h2>Darstellung</h2><div class="wahl">${[["auto", "Wie iPhone"], ["hell", "Hell"], ["dunkel", "Dunkel"]].map(([k, n]) => `<button data-tu="ansicht" data-w="${k}" aria-pressed="${lager.lesen("ansicht", "auto") === k}">${n}</button>`).join("")}</div></section>
    <section class="ende"><p class="klein">Daten vom ${e(D.stand.slice(8, 10) + "." + D.stand.slice(5, 7) + ". um " + D.stand.slice(11, 16))} Uhr. App ${VERSION}.</p></section></div>`;
}

/* ---------- Blatt: ein Duft ---------- */
let zeitraum = 90, loeschFrage = false;
function blattDuft(u) {
  const p = produkte().find((x) => x.u === u);
  if (!p) return null;
  const l = lage(p), g = p.vg != null ? D.vergleich[p.vg] : null, ruht = p.x === "pausiert";
  const notino = p.lp && /notino/.test(p.s);
  let h = `<div class="gross tafel${ton(p.f)}"><div class="bild">${bild(p.b)}</div>${p.f ? `<span class="familie">${familie(p.f)}</span>` : ""}</div>
    <div class="detail"><p class="marke">${e(p.m)}</p><h1>${e(p.n)}</h1><p class="zusatz">${e([p.g, p.s].filter(Boolean).join(", "))}</p>
    ${p.p != null ? `<div class="jetzt"><span class="ziffer">${euro(p.p)}</span>${p.lp ? `<p class="leise">statt ${euro(p.lp)}${notino ? "<br>oft nur mit Gutscheincode" : ""}</p>` : ""}</div>` : ""}
    ${ampelBlock(p) || `<p class="urteil">${ruht ? "Pausiert. Der Preis wird zurzeit nicht geprüft." : urteil(p, 1)}</p>`}
    ${p.wartet ? `<p class="wartet">${e(p.wartet)}</p>` : ""}
    <a class="knopf" href="${link(p.u)}" target="_blank" rel="noopener noreferrer">Bei ${e(p.s)} ansehen ${sym("raus")}</a></div>`;
  if (p.v.filter((x) => x[1] != null).length) {
    const spanneTage = heuteNr() - l.erster;
    h += `<div class="teil${ton(p.f)}"><h2>Preisverlauf</h2><div class="ablesen" id="ablesen"></div><div class="verlauf" id="verlauf" data-u="${e(p.u)}"></div>
      ${spanneTage > 30 ? `<div class="reiter zweit zeitraum">${[[30, "30 Tage"], [90, "90 Tage"], [9999, "Alles"]].map(([k, n]) => `<button data-tu="zeitraum" data-w="${k}" aria-pressed="${zeitraum === k}">${n}</button>`).join("")}</div>` : ""}
      <dl class="werte">${wert("Tiefster", l.tief)}${wert("Höchster", l.hoch)}${l.vorher != null ? `<div><dt>Davor</dt><dd><span class="ziffer">${euro(l.vorher)}</span><small>bis ${datum(ausTag(l.vorherBis))}</small></dd></div>` : ""}</dl></div>`;
  }
  if (g) h += `<div class="teil${ton(p.f)}"><h2>Was er anderswo kostet</h2>${shopVerlauf(g)}<div>${g.ang.map(angebot).join("")}</div><p class="klein vhinweis">Preise samt Versand nach Österreich für eine einzelne Bestellung.</p></div>`;
  if (!p.geht) {
    h += `<div class="teil"><h2>Dein Preisalarm</h2><div class="paar"><label class="feld"><span>Zielpreis</span><input class="geld" id="ziel" inputmode="decimal" autocomplete="off" placeholder="keiner" value="${eingabe(p.z)}"></label>
      <label class="feld"><span>Referenzpreis</span><input class="geld" id="ref" inputmode="decimal" autocomplete="off" placeholder="keiner" value="${eingabe(p.ref)}"></label></div>
      <p class="klein vhinweis">Der Alarm kommt, sobald der Preis unter dem Zielpreis liegt. Ohne Zielpreis zählt der Referenzpreis.</p>
      ${p.h ? `<p class="klein vhinweis">Deine Notiz: ${e(p.h)}</p>` : ""}<p class="fehler" id="fehler"></p>
      <button class="knopf" data-tu="speichern" data-u="${e(p.u)}">Speichern</button></div>
      <div class="teil"><button class="knopf hell" data-tu="abrufen" data-u="${e(p.u)}"${ruht ? " hidden" : ""}>Preis jetzt holen</button>
      <button class="knopf hell" data-tu="pause" data-u="${e(p.u)}" data-w="${ruht ? "" : "1"}">${ruht ? "Wieder beobachten" : "Pausieren"}</button>
      ${loeschFrage ? `<button class="knopf signal" data-tu="loeschen" data-u="${e(p.u)}">Wirklich von der Liste entfernen</button>` : '<button class="knopf hell" data-tu="frage">Von der Liste entfernen</button>'}</div>`;
  }
  return h;
}
const eingabe = (v) => (v == null ? "" : String(v.toFixed(2)).replace(".", ","));
const wert = (n, w) => (w ? `<div><dt>${n}</dt><dd><span class="ziffer">${euro(w[1])}</span><small>${datum(ausTag(w[0]))}</small></dd></div>` : "");
function angebot(a) {
  const u = link(a.u), tag = u ? `a href="${u}" target="_blank" rel="noopener noreferrer"` : "div", zu = u ? "a" : "div";
  if (!a.da) return `<${tag} class="angebot nicht"><span class="wer">${e(a.s)}</span><span class="ziffer">${a.p == null ? "nicht im Sortiment" : "nicht lieferbar"}</span>${a.h ? `<span class="was">${e(a.h)}</span>` : ""}</${zu}>`;
  const unsicher = /anders/.test(a.ab) ? "Anderer Barcode, bitte auf der Seite prüfen." : a.ab === "Name + Größe" ? "Gleicher Name und gleiche Größe, Barcode nicht bestätigt." : "";
  const was = [a.o, a.f ? `Noch ${euro(a.f)} bis zum günstigeren Versand` : ""].filter(Boolean).join(". ");
  return `<${tag} class="angebot${a.r === 1 ? " erster" : ""}"><span class="wer">${e(a.s)}</span><span class="ziffer">${euro(a.e != null ? a.e : a.p)}</span>
    <span class="was">${e(was)}${a.h ? `${was ? "<br>" : ""}${e(a.h[0].toUpperCase() + a.h.slice(1))}` : ""}${unsicher ? `<br>${unsicher}` : ""}</span>
    <span class="dazu">${a.e == null ? "ohne Versand" : a.v === 0 ? "Versand gratis" : `${euro(a.p)}<br>+ ${euro(a.v)} Versand`}</span></${zu}>`;
}

/* ---------- Verlauf je Shop: alle Linien fein, die gewählte kräftig ---------- */
function shopVerlauf(g) {
  const sv = Object.entries(g.sv || {}).filter(([, v]) => v.some((x) => x[1] != null));
  if (!sv.length) return "";
  const ab = Math.min(...sv.map(([, v]) => v[0][0]));
  if (heuteNr() - ab < 3) return `<p class="klein shopstart">Der Verlauf je Shop wird seit ${datum(ausTag(ab))} aufgezeichnet und füllt sich ab jetzt.</p>`;
  if (!sv.some(([s]) => s === verlaufShop)) verlaufShop = (g.ang.find((a) => a.r === 1 && g.sv[a.s]) || { s: sv[0][0] }).s;
  const ordnung = sv.map(([s]) => s).sort((a, b) => (g.ang.findIndex((x) => x.s === a) + 99) % 99 - (g.ang.findIndex((x) => x.s === b) + 99) % 99);
  return `<div class="reiter zweit shopwahl">${ordnung.map((s) => `<button data-tu="shopwahl" data-w="${e(s)}" aria-pressed="${s === verlaufShop}">${e(s)}</button>`).join("")}</div>${shopKurven(g, sv, ab)}`;
}
function shopKurven(g, sv, ab) {
  const B = Math.min(560, window.innerWidth || 393), H = 190, oben = 26, unten = 26, ende = heuteNr(), start = Math.max(ab, ende - 180);
  const alle = sv.flatMap(([, v]) => v.map((x) => x[1])).filter((x) => x != null);
  let lo = Math.min(...alle), hi = Math.max(...alle);
  const luft = Math.max((hi - lo) * 0.12, hi * 0.03); lo -= luft; hi += luft;
  const X = (t) => ((t - start) / (ende + 1 - start)) * B, Y = (p) => oben + (1 - (p - lo) / (hi - lo)) * (H - oben - unten), f = (n) => n.toFixed(1);
  const pfad = (v) => {
    let d = "", an = false;
    v.forEach(([t, p], i) => {
      const bis = i + 1 < v.length ? v[i + 1][0] : ende + 1;
      if (bis <= start) return;
      if (p == null) { an = false; return; }
      d += (an ? `V${f(Y(p))}` : `M${f(X(Math.max(t, start)))} ${f(Y(p))}`) + `H${f(X(bis))}`; an = true;
    });
    return d;
  };
  const w = g.sv[verlaufShop], pr = w.filter((x) => x[1] != null), tief = pr.reduce((a, b) => (b[1] < a[1] ? b : a)), jetzt = w[w.length - 1][1];
  return `<div class="verlauf shops"><svg viewBox="0 0 ${B} ${H}" role="img" aria-label="Preisverlauf samt Versand bei ${e(sv.map((x) => x[0]).join(", "))}. Hervorgehoben: ${e(verlaufShop)}.">
    ${sv.filter(([s]) => s !== verlaufShop).map(([, v]) => `<path class="neben" d="${pfad(v)}"/>`).join("")}<path class="kante" d="${pfad(w)}"/>
    <text x="20" y="${H - 7}">${datum(ausTag(start))}</text><text x="${B - 20}" y="${H - 7}" text-anchor="end">heute</text></svg></div>
    <p class="klein shopsatz"><b>${e(verlaufShop)}</b>: ${jetzt == null ? "zurzeit nicht lieferbar" : `jetzt ${euro(jetzt)}`}, am günstigsten ${euro(tief[1])} am ${datum(ausTag(tief[0]))}. Alle Preise samt Versand.</p>`;
}

/* ---------- Preisverlauf zeichnen ---------- */
function verlaufZeichnen() {
  const k = $("#verlauf");
  if (!k) return;                          // eigener Verlauf; der je Shop kommt fertig aus shopVerlauf()
  const p = produkte().find((x) => x.u === k.dataset.u);
  if (!p) return;
  const B = k.clientWidth || 393, H = 210, oben = 20, unten = 26, rand = 20, ende = heuteNr();
  const start = Math.max(p.v[0][0], ende - zeitraum + 1), v = [];
  p.v.forEach(([t, x], i) => {
    const bis = i + 1 < p.v.length ? p.v[i + 1][0] : ende + 99;
    if (bis > start && t <= ende) v.push({ von: Math.max(t, start), bis, p: x });
  });
  const preise = v.filter((s) => s.p != null).map((s) => s.p), sw = p.sw;
  if (!preise.length) { k.innerHTML = '<p class="klein leerchart">In diesem Zeitraum war er nicht lieferbar.</p>'; $("#ablesen").innerHTML = ""; return; }
  let lo = Math.min(...preise, sw != null ? sw : 1e9), hi = Math.max(...preise, sw != null ? sw : 0);
  const luft = Math.max((hi - lo) * 0.22, hi * 0.05); lo -= luft; hi += luft * 0.5;
  const breit = Math.max(1, (ende + 1 - start) * 1.04), X = (t) => ((t - start) / breit) * B, Y = (x) => oben + (1 - (x - lo) / (hi - lo)) * (H - oben - unten), f = (n) => n.toFixed(1);
  let kante = "", saft = "", an = false;
  v.forEach((s) => {
    if (s.p == null) { an = false; return; }
    const a = f(X(s.von)), z = f(Math.min(B, X(s.bis))), y = f(Y(s.p));
    kante += (an ? `V${y}` : `M${a} ${y}`) + `H${z}`; an = true;
    saft += `M${a} ${H - unten}V${y}H${z}V${H - unten}Z`;
  });
  const zielY = sw != null ? Y(sw) : 0;
  k.innerHTML = `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="Preisverlauf von ${datum(ausTag(start))} bis ${datum(ausTag(ende))}, tiefster Preis ${euro(Math.min(...preise))}, höchster ${euro(Math.max(...preise))}">
    <path class="saft" d="${saft}"/><path class="kante" d="${kante}"/>
    ${sw != null ? `<line class="ziel" x1="0" x2="${B}" y1="${f(zielY)}" y2="${f(zielY)}"/><text class="ziel-text" x="${rand}" y="${f(zielY - 6)}">${p.z != null ? "Zielpreis" : "Referenzpreis"} ${euro(sw)}</text>` : ""}
    <text x="${rand}" y="${H - 7}">${datum(ausTag(start))}</text><text x="${B - rand}" y="${H - 7}" text-anchor="end">${ende === tagNr(new Date()) ? "heute" : datum(ausTag(ende))}</text>
    <line class="lot" y1="${oben - 10}" y2="${H - unten}" visibility="hidden"/><circle class="punkt" r="5" visibility="hidden"/></svg>`;
  const lot = $(".lot", k), punkt = $(".punkt", k), lesen = $("#ablesen");
  const zeige = (t) => {
    const s = v.find((x) => t >= x.von && t < x.bis);
    lesen.innerHTML = t == null || !s ? '<span class="leise">Mit dem Finger über die Kurve fahren</span>' : `<span>${datum(ausTag(t))}</span><span class="${s.p == null ? "leise" : "ziffer"}">${s.p == null ? "nicht lieferbar" : euro(s.p)}</span>`;
    const sicht = t != null && s;
    lot.setAttribute("visibility", sicht ? "visible" : "hidden");
    punkt.setAttribute("visibility", sicht && s.p != null ? "visible" : "hidden");
    if (sicht) { const x = f(X(t + 0.5)); lot.setAttribute("x1", x); lot.setAttribute("x2", x); punkt.setAttribute("cx", x); if (s.p != null) punkt.setAttribute("cy", f(Y(s.p))); }
  };
  const aus = (ev) => { const r = k.getBoundingClientRect(); zeige(Math.max(start, Math.min(ende, start + Math.floor(((ev.clientX - r.left) / r.width) * breit)))); };
  k.onpointerdown = aus; k.onpointermove = aus; k.onpointerleave = () => zeige(null); k.onpointercancel = () => zeige(null);
  zeige(null);
}

/* ---------- Blatt: eine Neuheit ---------- */
function blattNeuheit(i) {
  const n = D.neu[i];
  if (!n) return null;
  const drauf = produkte().find((p) => kern(p.u) === kern(n.u));
  const was = n.a === "n" ? `Neu bei ${e(n.s)} seit ${datum(ausIso(n.d))}.` : n.a === "w" ? `Seit ${datum(ausIso(n.d))} bei ${e(n.s)} wieder lieferbar.` : `Am ${datum(ausIso(n.d))} bei ${e(n.s)} reduziert, aktuell <b>${Math.abs(Math.round(n.pc))}\u202f%</b> unter dem Preis davor.`;
  return `<div class="gross tafel${ton(n.f)}"><div class="bild">${bild(n.b)}</div>${n.f ? `<span class="familie">${familie(n.f)}</span>` : ""}</div>
    <div class="detail"><p class="marke">${e(n.m)}</p><h1>${e(n.n)}</h1><p class="zusatz">${e([n.g, n.s].filter(Boolean).join(", "))}</p>
    <div class="jetzt"><span class="ziffer">${euro(n.p)}</span>${n.st && n.st > n.p ? `<p class="leise">statt ${euro(n.st)}</p>` : ""}</div><p class="urteil">${was}${n.da === false ? " Zurzeit nicht lieferbar." : ""}</p>
    <a class="knopf${drauf ? "" : " hell"}" href="${link(n.u)}" target="_blank" rel="noopener noreferrer">Bei ${e(n.s)} ansehen ${sym("raus")}</a></div>
    ${drauf ? `<div class="teil"><p class="absatz">Steht auf deiner Liste.</p><button class="knopf hell" data-tu="duft" data-u="${e(drauf.u)}">Preisverlauf ansehen</button></div>`
    : `<div class="teil"><h2>Auf meine Liste</h2><label class="feld"><span>Zielpreis</span><input class="geld" id="ziel" inputmode="decimal" autocomplete="off" placeholder="keiner"><small>Ohne Zielpreis kommt der Alarm, sobald er weniger als ${euro(n.p)} kostet.</small></label>
      <p class="fehler" id="fehler"></p><button class="knopf" data-tu="aufnehmen" data-i="${i}">Auf meine Liste setzen</button></div>`}`;
}

/* ---------- Blatt: Link hinzufügen ---------- */
function blattPlus() {
  return `<div class="plusblatt"><header class="seitenkopf"><h1>Duft aufnehmen</h1><p class="leise">Öffne den Duft im Shop, kopiere den Link und füge ihn hier ein.</p></header>
    <div class="teil formular"><label class="feld"><span>Link zum Produkt</span><input id="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://"></label>
    <div class="paar"><label class="feld"><span>Zielpreis</span><input class="geld" id="ziel" inputmode="decimal" autocomplete="off" placeholder="keiner"></label>
    <label class="feld"><span>Referenzpreis</span><input class="geld" id="ref" inputmode="decimal" autocomplete="off" placeholder="aktuell"></label></div>
    <p class="klein vhinweis">Der Alarm kommt, sobald der Preis unter dem Zielpreis liegt. Ohne Zielpreis zählt der Referenzpreis. Lässt du auch ihn leer, gilt der aktuelle Preis.</p>
    <label class="feld"><span>Notiz</span><input id="hinweis" autocomplete="off" maxlength="400"></label>
    <p class="fehler" id="fehler"></p><button class="knopf" data-tu="neuerlink">Auf meine Liste setzen</button></div></div>`;
}

/* ---------- Zugang ---------- */
function seiteZugang(text) {
  return `<div class="zugang"><div class="kopf">Parfum Preisradar</div><svg class="flakon" viewBox="0 0 24 24" aria-hidden="true">${FLAKON}</svg>
    <p class="absatz">${e(text || "Öffne deinen persönlichen Link oder füge ihn hier ein.")}</p>
    <label class="feld"><span>Persönlicher Link</span><input id="zlink" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://"></label>
    <p class="fehler" id="fehler"></p><button class="knopf" data-tu="zugang">Öffnen</button><button class="knopf hell" data-tu="vorschau">Mit Beispieldaten ansehen</button></div>`;
}
function zugangLesen(text) {
  const m = /[#&]z=([A-Za-z0-9_-]{40,120})~([A-Za-z0-9_-]{24,80})/.exec(text || "");
  return m ? { id: m[1], k: m[2] } : null;
}

/* ---------- Zeichnen ---------- */
const SEITEN = { heute: seiteHeute, duefte: seiteDuefte, neu: seiteNeu, steuerung: seiteSteuerung };
function zeichnen(behalten) {
  const m = $("#seite"), y = window.scrollY;
  if (!zugang) { m.innerHTML = seiteZugang(zugangText); $("#leiste").hidden = true; randfarbe(); return; }
  if (!D) {
    m.innerHTML = `<div class="zugang"><div class="kopf">Parfum Preisradar</div><svg class="flakon" viewBox="0 0 24 24" aria-hidden="true">${FLAKON}</svg><p class="absatz">${e(netzFehler || "Deine Düfte werden geladen.")}</p>${netzFehler ? '<button class="knopf" data-tu="neuladen">Erneut versuchen</button>' : ""}</div>`;
    $("#leiste").hidden = true; randfarbe(); return;
  }
  const aktiv = document.activeElement && document.activeElement.id;
  if (behalten && seite === "duefte" && aktiv === "suche") { $("#liste").innerHTML = duefteListe(); return; }
  if (behalten && seite === "steuerung" && aktiv === "zeit") return;
  const streifen = $(".streifen", m), sx = streifen ? streifen.scrollLeft : 0;
  m.innerHTML = block(SEITEN[seite]());
  document.body.classList.toggle("im-studio", seite === "steuerung");
  if (behalten) { if (sx && $(".streifen", m)) $(".streifen", m).scrollLeft = sx; window.scrollTo(0, y); } else window.scrollTo(0, rollen[seite] || 0);
  leisteZeichnen();
  randfarbe();
}
function leisteZeichnen() {
  const n = $("#leiste"), w = unterwegs().length;
  n.hidden = false;
  n.className = seite === "steuerung" ? "studio" : "";
  n.innerHTML = "<div>" + [["heute", "Heute"], ["duefte", "Düfte"], ["plus", "Aufnehmen"], ["neu", "Neuheiten"], ["steuerung", "Steuerung"]].map(([k, t]) =>
    k === "plus" ? `<button class="plus" data-tu="plus">${sym(k)}${t}</button>` : `<button data-tu="seite" data-s="${k}"${seite === k ? ' aria-current="page"' : ""}>${sym(k)}<span>${t}</span>${k === "steuerung" && w ? '<i class="warte-punkt"></i>' : ""}</button>`).join("") + "</div>";
}
function seiteWechseln(s) {
  if (s === seite) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  rollen[seite] = window.scrollY; seite = s; neueZeit = ""; zeichnen();
}

/* Blatt über der Seite; Zurück-Geste schließt es */
function blattOeffnen(inhalt) {
  const war = !!blattInhalt;
  blattInhalt = inhalt; loeschFrage = false;
  if (!blattZeichnen()) { blattInhalt = null; return; }
  $("#blatt").classList.remove("zu"); $("#blatt").hidden = false;
  document.documentElement.classList.add("fest");
  if (war) $("#blatt .flaeche").scrollTop = 0; else history.pushState({ blatt: 1 }, "");
  randfarbe();
}
function blattZeichnen(behalten) {
  const b = $("#blatt"), alt = $(".flaeche", b), y = alt ? alt.scrollTop : 0;
  if (behalten && alt && alt.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return true;
  const entwurf = {};
  if (behalten) ["ziel", "ref", "url", "hinweis"].forEach((i) => { const x = $("#" + i, b); if (x && x.value !== x.defaultValue) entwurf[i] = x.value; });
  const html = blattInhalt.art === "duft" ? blattDuft(blattInhalt.u) : blattInhalt.art === "neuheit" ? blattNeuheit(blattInhalt.i) : blattPlus();
  if (!html) return false;
  if (alt && behalten) { $(".innen", b).innerHTML = block(html); alt.scrollTop = y; }
  else b.innerHTML = `<div class="flaeche" role="dialog" aria-modal="true" tabindex="-1"><div class="innen">${block(html)}</div></div><button class="schliessen" data-tu="zu" aria-label="Schließen">${sym("zu")}</button>`;
  Object.entries(entwurf).forEach(([i, w]) => { const x = $("#" + i, b); if (x) x.value = w; });
  verlaufZeichnen();
  if (!behalten) $(".flaeche", b).focus({ preventScroll: true });
  return true;
}
function blattZu(ausVerlauf) {
  if (!blattInhalt) return;
  if (!ausVerlauf) { history.back(); return; }
  blattInhalt = null;
  const b = $("#blatt");
  b.classList.add("zu"); document.documentElement.classList.remove("fest");
  setTimeout(() => { if (!blattInhalt) { b.hidden = true; b.innerHTML = ""; } }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250);
  zeichnen(true);
}
window.addEventListener("popstate", () => blattZu(true));

let meldeUhr;
function melden(t) {
  $("#meldung").innerHTML = `<p>${e(t)}</p>`;
  clearTimeout(meldeUhr); meldeUhr = setTimeout(() => { $("#meldung").innerHTML = ""; }, 2200 + t.length * 45);
}

/* ---------- Netz ---------- */
async function google(nutzlast) {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 30000);
  try {
    // text/plain: so verlangt der Browser keine Vorabfrage, die Google nicht beantwortet
    const r = await fetch(`https://script.google.com/macros/s/${zugang.id}/exec`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ k: zugang.k }, nutzlast)), signal: ab.signal, credentials: "omit", cache: "no-store" });
    return await r.json();
  } finally { clearTimeout(t); }
}
let laeuft = false, nochmal = false, aussetzer = 0, takt, zugangText = "";
async function abgleichen() {
  if (!zugang || demo) return;
  if (laeuft) { nochmal = true; return; }
  laeuft = true; nochmal = false; clearTimeout(takt);
  try {
    for (const b of offen.slice()) {        // erst eigene Änderungen abgeben
      const r = await google({ action: "app_befehl", id: b.id, art: b.art, daten: b.daten });
      if (r.ok) { b.gesendet = true; lager.schreiben("offen", offen); }
      else if (r.code !== "schluessel") { offen = offen.filter((x) => x !== b); lager.schreiben("offen", offen); melden(r.fehler || "Google hat die Änderung abgelehnt."); }
      else throw Object.assign(new Error(), { zugang: true });
    }
    const r = await google({ action: "app_lesen", stand: D ? D.stand : "" });
    if (!r.ok) throw Object.assign(new Error(r.fehler), { zugang: r.code === "schluessel" });
    netzFehler = ""; aussetzer = 0;
    fertigMelden(r.befehle);
    netz = { befehle: r.befehle, mac: r.mac, jetzt: r.jetzt, geholt: Date.now() };
    offen = offen.filter((b) => !r.befehle.some((x) => x.id === b.id));
    if (r.daten && r.daten.v === 1) { D = r.daten; lager.schreiben("daten", D); }
    lager.schreiben("netz", netz); lager.schreiben("offen", offen);
    auffrischen();
  } catch (x) {
    if (x.zugang) { zugang = null; D = null; ["zugang", "daten", "netz"].forEach((k) => lager.schreiben(k, null)); zugangText = "Dieser Link ist nicht mehr gültig. Bitte füge den aktuellen ein."; zeichnen(); laeuft = false; return; }
    // Google antwortet selten einmal nicht: erst zweimal still wiederholen
    if (++aussetzer < 3 && navigator.onLine !== false) { laeuft = false; takt = setTimeout(abgleichen, 2500 * aussetzer); return; }
    netzFehler = navigator.onLine === false ? "Dein iPhone ist offline. Du siehst den letzten Stand." : "Google antwortet gerade nicht. Du siehst den letzten Stand.";
    if (!D) netzFehler = netzFehler.replace(" Du siehst den letzten Stand.", "");
    auffrischen();
  }
  laeuft = false;
  if (nochmal) { abgleichen(); return; }
  if (document.visibilityState === "visible") takt = setTimeout(abgleichen, netzFehler ? 20000 : unterwegs().length ? 5000 : 60000);
}
function fertigMelden(neu) {
  const vorher = new Map(netz.befehle.map((b) => [b.id, b.status]));
  offen.forEach((b) => vorher.set(b.id, "wartet"));
  neu.slice().reverse().forEach((b) => {
    const v = vorher.get(b.id);
    if (v && v !== b.status && (b.status === "fertig" || b.status === "fehler") && (v === "wartet" || v === "läuft")) melden(b.meldung);
  });
}
let letztesBild = "";
function auffrischen() {
  const bildJetzt = JSON.stringify([D && D.stand, netz.befehle, offen.length, netzFehler, seite === "steuerung" && macText()]);
  if (bildJetzt === letztesBild) return;
  letztesBild = bildJetzt;
  if (blattInhalt && !blattZeichnen(true)) blattZu();
  if (!blattInhalt) zeichnen(true);
}
function befehl(art, daten, text) {
  if (demo) { vorschauBefehl(art, daten); return; }
  const z = new Uint8Array(12); crypto.getRandomValues(z);
  offen.push({ id: "b-" + Array.from(z, (b) => b.toString(36).padStart(2, "0")).join(""), t: Date.now(), art, daten: daten || {} });
  lager.schreiben("offen", offen);
  if (text) melden(text);
  letztesBild = ""; auffrischen(); abgleichen();
}

/* ---------- Vorschau: erfundene Beispieldaten, ohne MacBook, ohne Google, ohne Schlüssel ---------- */
function vorschauStarten() {
  const los = () => {
    demo = true; zugang = { id: "", k: "" }; offen = []; netzFehler = "";
    D = window.beispielDaten(tagNr(new Date())); netz = { befehle: [], mac: Date.now(), jetzt: Date.now(), geholt: Date.now() };
    seite = "heute"; zeichnen(); melden("Vorschau mit erfundenen Düften und Preisen.");
  };
  if (window.beispielDaten) { los(); return; }
  const s = document.createElement("script");
  s.src = "beispiel.js"; s.onload = los; s.onerror = () => melden("Die Beispieldaten sind gerade nicht erreichbar.");
  document.head.append(s);
}
function vorschauBefehl(art, d) {
  const p = D.produkte.find((x) => x.u === d.url);
  if (art === "pausieren") p.x = d.an ? "pausiert" : "aktiv";
  else if (art === "loeschen") D.produkte = D.produkte.filter((x) => x !== p);
  else if (art === "aendern") { if ("ziel" in d) p.z = d.ziel; if ("ref" in d) p.ref = d.ref; p.sw = p.z != null ? p.z : p.ref; p.al = p.p != null && p.sw != null && p.p < p.sw; }
  else if (art === "push") D.einst.push[d.was] = d.an;
  else if (art === "shop") shopSchalten(D.einst, d.name, d.an);
  else if (art === "scanzeit") D.einst.scan_zeit = d.zeit;
  else { melden("Das geht nur mit deinen echten Daten."); return; }
  melden("In der Vorschau geändert."); letztesBild = "";
  if (blattInhalt && !blattZeichnen(true)) blattZu();
  if (!blattInhalt) zeichnen(true);
}

/* ---------- Eingaben ---------- */
function geld(id) {
  const x = $("#" + id), t = x ? x.value.replace(/[€\s]/g, "").replace(",", ".") : "";
  if (t === "") return null;
  const n = Number(t);
  if (!isFinite(n) || n <= 0 || n > 100000) { $("#fehler").textContent = "Bitte einen Preis wie 24,90 eingeben."; x.focus(); return undefined; }
  return Math.round(n * 100) / 100;
}
const TU = {
  seite: (d) => seiteWechseln(d.s),
  guenstig: () => { filter.duefte = "gut"; filter.sort = "ersparnis"; rollen.duefte = 0; seiteWechseln("duefte"); },
  filter: (d) => { filter[d.k] = d.w; filter.mehr = 1; zeichnen(true); },
  mehr: () => { filter.mehr++; zeichnen(true); },
  duft: (d) => blattOeffnen({ art: "duft", u: d.u }),
  neuheit: (d) => blattOeffnen({ art: "neuheit", i: Number(d.i) }),
  plus: () => blattOeffnen({ art: "plus" }),
  zu: () => blattZu(),
  ampel: (d) => { filter.duefte = d.w === "gut" ? "gutpreis" : d.w; filter.sort = "ersparnis"; rollen.duefte = 0; seiteWechseln("duefte"); },
  shopwahl: (d) => { verlaufShop = d.w; blattZeichnen(true); },
  vorschau: () => vorschauStarten(),
  zeitraum: (d) => { zeitraum = Number(d.w); blattZeichnen(true); },
  frage: () => { loeschFrage = true; blattZeichnen(true); },
  speichern: (d) => {
    const p = produkte().find((x) => x.u === d.u), ziel = geld("ziel"), ref = ziel === undefined ? undefined : geld("ref");
    if (ziel === undefined || ref === undefined) return;
    const neu = { url: d.u };
    if (ziel !== p.z) neu.ziel = ziel;
    if (ref !== p.ref) neu.ref = ref;
    if (Object.keys(neu).length === 1) { melden("Es gibt nichts zu speichern."); return; }
    if (document.activeElement) document.activeElement.blur();
    befehl("aendern", neu, "Wird gespeichert.");
  },
  abrufen: (d) => befehl("abrufen", { url: d.u }, "Preis wird geholt."),
  pause: (d) => befehl("pausieren", { url: d.u, an: !!d.w }, d.w ? "Wird pausiert." : "Wird wieder beobachtet."),
  loeschen: (d) => { befehl("loeschen", { url: d.u }, "Wird entfernt."); blattZu(); },
  aufnehmen: (d) => {
    const n = D.neu[Number(d.i)], ziel = geld("ziel");
    if (ziel === undefined) return;
    befehl("hinzufuegen", { url: n.u, ziel, ref: n.p, marke: n.m, name: n.n, zusatz: n.g, bild: n.b, familie: n.f }, "Wird aufgenommen.");
    blattZu();
  },
  neuerlink: () => {
    const m = /https?:\/\/[^\s<>"']+/.exec($("#url").value);       // Teilen-Text enthält oft mehr als den Link
    if (!m) { $("#fehler").textContent = "Hier fehlt noch ein Link, der mit https:// beginnt."; $("#url").focus(); return; }
    const ziel = geld("ziel"), ref = ziel === undefined ? undefined : geld("ref");
    if (ziel === undefined || ref === undefined) return;
    const schon = produkte().find((p) => kern(p.u) === kern(m[0]) && p.u.split("?")[0] === p.u);
    befehl("hinzufuegen", { url: schon ? schon.u : m[0], ziel, ref, hinweis: $("#hinweis").value.trim() }, "Wird aufgenommen.");
    seite = "duefte"; blattZu();
  },
  scan: () => befehl("scan", {}, "Scan wird gestartet."),
  push: (d) => befehl("push", { was: d.w, an: !einstellung().push[d.w] }),
  shop: (d) => befehl("shop", { name: d.w, an: !shopAn(einstellung(), d.w) }),
  zeit: () => { const z = neueZeit; neueZeit = ""; befehl("scanzeit", { zeit: z }, "Uhrzeit wird umgestellt."); },
  ansicht: (d) => { lager.schreiben("ansicht", d.w); ansichtSetzen(d.w); zeichnen(true); },
  neuladen: () => { netzFehler = ""; zeichnen(); abgleichen(); },
  zugang: () => {
    const z = zugangLesen($("#zlink").value);
    if (!z) { $("#fehler").textContent = "Das ist nicht dein persönlicher Link. Er enthält das Zeichen #."; return; }
    zugangSetzen(z); zeichnen(); abgleichen();
  },
};
function zugangSetzen(z) {
  const alt = lager.lesen("zugang", null);
  if (alt && alt.id + alt.k !== z.id + z.k) { D = null; offen = []; netz = { befehle: [], mac: 0, jetzt: 0, geholt: 0 }; ["daten", "offen", "netz"].forEach((k) => lager.schreiben(k, null)); }
  zugang = z; lager.schreiben("zugang", z);
  // Der Link bleibt in der Adresse: So nimmt ihn „Zum Home-Bildschirm“ mit.
  history.replaceState(null, "", location.pathname + "#z=" + z.id + "~" + z.k);
}
document.addEventListener("click", (ev) => {
  const k = ev.target.closest("[data-tu]");
  if (k && TU[k.dataset.tu]) { ev.preventDefault(); TU[k.dataset.tu](k.dataset); }
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "suche") { filter.suche = ev.target.value; $("#liste").innerHTML = block(duefteListe()); }
  if (ev.target.id === "zeit" && ev.target.value) { neueZeit = ev.target.value; $(".uhr .ziffer").textContent = neueZeit; }
  if ($("#fehler")) $("#fehler").textContent = "";
});
document.addEventListener("focusout", (ev) => { if (ev.target.id === "zeit" && neueZeit) setTimeout(() => zeichnen(true), 50); });
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && blattInhalt) blattZu();
  if (ev.key === "Enter" && ev.target.id === "suche") ev.target.blur();
});
/* Bild nicht ladbar: gezeichneter Flakon statt eines kaputten Symbols */
document.addEventListener("error", (ev) => {
  if (ev.target.tagName === "IMG") { const s = document.createElement("span"); s.className = "ersatz"; s.innerHTML = sym("flakon"); ev.target.replaceWith(s); }
}, true);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") abgleichen(); else clearTimeout(takt); });
window.addEventListener("online", abgleichen);
window.addEventListener("resize", () => verlaufZeichnen());
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", randfarbe);

/* ---------- Start ---------- */
ansichtSetzen(lager.lesen("ansicht", "auto"));
const ausLink = zugangLesen(location.hash) || lager.lesen("zugang", null);
if (ausLink) zugangSetzen(ausLink);
else if (location.hash === "#vorschau") vorschauStarten();
if (D && D.v !== 1) D = null;
zeichnen();
abgleichen();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
