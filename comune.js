"use strict";
const $ = id => document.getElementById(id);
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const SETT = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

/* ---------- date e testo ---------- */
const due = n => String(n).padStart(2, "0");
const chiave = d => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
const daChiave = k => { const [a, m, g] = k.split("-").map(Number); return new Date(a, m - 1, g); };
const piu = (k, n) => { const d = daChiave(k); d.setDate(d.getDate() + n); return chiave(d); };
const lunedi = k => piu(k, -((daChiave(k).getDay() + 6) % 7));
const oggi = () => chiave(new Date());
const oraDaMinuti = m => `${due(Math.floor(m / 60))}:${due(m % 60)}`;
const pulisci = s => (s || "").replace(/\s+/g, " ").trim();
const maiuscola = s => s.charAt(0).toUpperCase() + s.slice(1);
const nomiPropri = s => s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const dataLunga = k => { const d = daChiave(k); return `${SETT[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`; };
const materia = s => maiuscola(pulisci(s).toLowerCase()).replace(/ (ii|iii|iv|v|vi)$/, m => m.toUpperCase());
const luogo = s => pulisci(s).replace(/\s+-\s+/, ", ");

/* ---------- lettura dell'orario ---------- */
// Usa la versione HTML del foglio: solo lì le celle unite dicono quanto dura una lezione.
function leggiOrario(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const griglia = [], giorni = {};
  let r = 0, col8 = 2, aula = "";
  for (const tr of doc.querySelectorAll("table tbody tr")) {
    const celle = [...tr.children].filter(c => c.tagName === "TD" && !c.classList.contains("freezebar-cell"));
    if (!celle.length) continue;
    const riga = griglia[r] ||= [];
    let c = 0;
    for (const td of celle) {
      while (riga[c]) c++;
      const cella = { t: pulisci(td.textContent), c, w: td.colSpan };
      for (let y = 0; y < td.rowSpan; y++) for (let x = 0; x < td.colSpan; x++) (griglia[r + y] ||= [])[c + x] = cella;
      c += td.colSpan;
    }
    r++;
    const i8 = riga.findIndex(x => x && x.t === "08:00");
    if (i8 >= 0) { col8 = i8; continue; }
    const primo = riga[0]?.t || "";
    if (!aula && /^aula\b/i.test(primo)) aula = luogo(primo);
    const m = primo.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
    const mese = m ? MESI.indexOf(m[2]) : -1;
    if (mese < 0) continue;
    const voci = [];
    for (const x of new Set(riga.slice(col8, col8 + 24))) {
      if (!x || !x.t) continue;
      const base = { inizio: oraDaMinuti(480 + (x.c - col8) * 30), fine: oraDaMinuti(480 + (x.c - col8 + x.w) * 30) };
      const intera = x.w >= 20;
      // "416" da solo è il codice di un altro corso che usa l'aula
      if (/occupat|^\d+$/i.test(x.t)) voci.push({ tipo: "avviso", testo: x.t, ...(intera ? {} : base) });
      else if (intera) voci.push({ tipo: "tutto", testo: x.t });
      else {
        const p = x.t.match(/^(.*?)\s*\((prof[^)]*)\)\s*(.*)$/i);
        const coda = p ? p[3].replace(/^[-–\s]+/, "") : "", altrove = /^aula\b/i.test(coda);
        voci.push({ tipo: "lezione", ...base, titolo: p ? p[1] : x.t, docente: p ? pulisci(p[2]).replace(/\p{Lu}{2,}/gu, nomiPropri) : "", nota: altrove ? "" : coda, ...(altrove && { aula: luogo(coda) }) });
      }
    }
    giorni[chiave(new Date(+m[3], mese, +m[1]))] = voci;
  }
  if (!Object.keys(giorni).length) throw new Error("formato");
  return { aula, giorni };
}

function leggiCsv(t) {
  const righe = [[]]; let v = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += c; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ",") { righe.at(-1).push(v); v = ""; }
    else if (c === "\n") { righe.at(-1).push(v); v = ""; righe.push([]); }
    else if (c !== "\r") v += c;
  }
  righe.at(-1).push(v);
  return righe;
}

function leggiEsami(csv) {
  const [testa, ...righe] = leggiCsv(csv);
  const col = re => testa.findIndex(x => re.test(x));
  const iData = col(/data/i), iDoc = col(/docent/i), iAtt = col(/attivit/i), iAula = col(/^\s*aula/i);
  if (iData < 0 || iAtt < 0 || iAula < 0) throw new Error("formato");
  const esami = [];
  for (const r of righe) {
    const m = (r[iData] || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2})[:.](\d{2}))?/);
    if (!m) continue;
    const a = pulisci(r[iAtt]).match(/^(?:\[(\w+)\])?\s*(.*)$/);
    esami.push({ tipo: "esame", data: `${m[3]}-${due(m[2])}-${due(m[1])}`, inizio: m[4] ? `${due(m[4])}:${m[5]}` : "", titolo: materia(a[2]), codice: a[1] || "",
      anno: DATI.annoEsame[a[1]] || "", docente: nomiPropri(pulisci(r[iDoc])), aula: luogo(r[iAula]) });
  }
  return esami;
}

/* ---------- memoria nel browser ---------- */
const memoria = {
  leggi(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  scrivi(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memoria piena o bloccata: si va avanti senza */ } }
};

async function prendi(url) {
  const r = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(r.status);
  return r.text();
}

function el(tag, attr = {}, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith("on")) e[k] = v;
    else if (k === "class") e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...figli.flat().filter(x => x !== "" && x != null && x !== false));
  return e;
}
// Nei dati gli anni sono in numeri romani, sullo schermo si scrivono 1-6
const NUMERI = ["I", "II", "III", "IV", "V", "VI"];
const numero = a => NUMERI.indexOf(a) + 1;
const nomeAnno = a => numero(a) + "° anno";
function bollo(anno) {
  const nome = anno ? nomeAnno(anno) : "Anno da indicare";
  const b = el("span", { class: "bollo", role: "img", "aria-label": nome, title: nome }, anno ? String(numero(anno)) : "?");
  if (anno) b.style.setProperty("--c", `var(--${anno})`);
  return b;
}

/* ---------- lezioni ufficiali + modifiche degli admin ---------- */
// Una modifica vale solo finché nel foglio c'è ancora la lezione a cui si riferisce.
const riguarda = (m, k, v) => m.data === k && m.inizio === v.inizio && m.titolo === v.titolo;
function unisci(orario, modifiche, anno) {
  const g = {}, metti = (k, v) => (g[k] ||= []).push(v);
  const mie = modifiche.filter(m => m.anno === anno);
  for (const [k, voci] of Object.entries(orario.giorni)) {
    g[k] ||= [];
    for (const v of voci) {
      if (v.tipo !== "lezione") { metti(k, v); continue; }
      const l = { ...v, aula: v.aula || orario.aula, anno }, uff = { ...l, data: k };
      const m = mie.find(x => (x.tipo === "annulla" || x.tipo === "modifica") && riguarda(x, k, v));
      if (!m) metti(k, { ...l, uff });
      else if (m.tipo === "annulla") metti(k, { ...l, uff, m, mod: "Annullata", annullata: true, nota: m.nota });
      else {
        const { data, ...campi } = m.cambia;
        metti(data || k, { ...l, ...campi, uff, m, mod: "Modificata", nota: m.nota, prima: `${data ? dataLunga(k) + ", " : ""}${v.inizio}–${v.fine}, ${l.aula}` });
      }
    }
  }
  for (const m of mie) if (m.tipo === "aggiungi" && !doppia(orario, m)) metti(m.data, { tipo: "lezione", inizio: m.inizio, titolo: m.titolo, ...m.cambia, anno, m, mod: "Aggiunta", nota: m.nota });
  for (const k in g) g[k].sort(perOra);
  return g;
}
const perOra = (a, b) => (a.inizio || "").localeCompare(b.inizio || "");
// Una lezione aggiunta che poi la segreteria inserisce non va mostrata due volte
const doppia = (orario, m) => (orario.giorni[m.data] || []).some(v => v.tipo === "lezione" && v.inizio === m.inizio && v.titolo.toLowerCase() === m.titolo.toLowerCase());
const urlOrario = anno => `${DATI.orario}/pubhtml/sheet?headers=false&gid=${DATI.anni[anno]}`;
