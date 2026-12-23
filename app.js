"use strict";
const OGNI = 5 * 60 * 1000;
const TUTTI = Object.keys(DATI.anni);

const pref = Object.assign({ anno: "tutto", scheda: "lezioni", tema: "" }, memoria.leggi("preferenze"));
if (!NUMERI.includes(pref.anno)) pref.anno = "tutto";
if (pref.scheda !== "esami") pref.scheda = "lezioni";
for (const k of Object.keys(pref)) if (!["anno", "scheda", "tema"].includes(k)) delete pref[k];
const salva = () => memoria.scrivi("preferenze", pref);
// Anni di cui mostrare le lezioni: può essere vuoto, se l'anno scelto non è nel documento
const mostrati = () => TUTTI.filter(a => pref.anno === "tutto" || a === pref.anno);

/* ---------- caricamento ---------- */
const stato = { orari: {}, esami: null, modifiche: [], letto: {}, errori: {}, passati: false, giorno: oggi(), caricando: true };
let turno = 0;

async function fonte(nome, ottieni, fatto) {
  const mio = turno;
  try {
    const dati = await ottieni();
    if (mio !== turno) return;
    delete stato.errori[nome];
    stato.letto[nome] = Date.now();
    fatto(dati);
    disegna();
  } catch (e) {
    if (mio === turno) stato.errori[nome] = e.message === "formato" ? "formato" : "rete";
  }
}
function dallaMemoria() {
  const prendiDa = (nome, dove, fatto) => { const x = memoria.leggi(dove); if (x) { fatto(x.dati); stato.letto[nome] = x.quando; } };
  prendiDa("modifiche", "modifiche", m => { stato.modifiche = m; });
  prendiDa("esami", "esami", e => { stato.esami = e.map(x => ({ ...x, anno: DATI.annoEsame[x.codice] || "" })); });
  for (const a of TUTTI) prendiDa("lezioni-" + a, "orario-" + a, o => { stato.orari[a] = o; });
}
async function carica() {
  const mio = ++turno, conserva = (k, dati) => memoria.scrivi(k, { quando: Date.now(), dati });
  stato.caricando = true; stato.errori = {}; disegnaStato();
  await Promise.all([
    fonte("esami", async () => leggiEsami(await prendi(`${DATI.aule}/pub?gid=${DATI.auleGid}&single=true&output=csv`)), nuovi => {
      // Gli esami già passati restano anche se vengono tolti dal foglio
      const id = x => x.data + x.codice + x.titolo, visti = new Set(nuovi.map(id));
      stato.esami = [...(stato.esami || []).filter(x => x.data < oggi() && !visti.has(id(x))), ...nuovi];
      conserva("esami", stato.esami);
    }),
    fonte("modifiche", Archivio.leggi, m => { stato.modifiche = m; conserva("modifiche", m); }),
    ...mostrati().map(a => fonte("lezioni-" + a, async () => leggiOrario(await prendi(urlOrario(a))), o => { stato.orari[a] = o; conserva("orario-" + a, o); }))
  ]);
  if (mio !== turno) return;
  stato.caricando = false;
  disegna();
}

/* ---------- lezioni ---------- */
function lezioni() {
  const g = {};
  for (const a of mostrati()) if (stato.orari[a])
    for (const [k, voci] of Object.entries(unisci(stato.orari[a], stato.modifiche, a))) (g[k] ||= []).push(...voci.map(v => ({ ...v, anno: a })));
  for (const k in g) g[k].sort(perOra);
  return g;
}
const vera = v => v.tipo === "lezione" && !v.annullata;
const festivo = k => [0, 6].includes(daChiave(k).getDay());

function scheda(v) {
  return el("article", { class: "scheda" + (v.tipo === "esame" ? " esame" : "") + (v.annullata ? " annullata" : "") },
    el("div", {},
      v.mod && el("p", { class: "mod" }, `${v.mod} dagli studenti` + (v.nota ? `: ${v.nota}` : "")),
      el("h4", {}, v.titolo),
      v.fine && el("p", { class: "ore" }, `${v.inizio}–${v.fine}`),
      v.aula && el("p", { class: "aula" }, v.aula),
      v.docente && el("p", {}, v.docente),
      !v.mod && v.nota && el("p", {}, v.nota),
      v.prima && el("p", {}, `Nel foglio ufficiale: ${v.prima}`)),
    bollo(v.anno));
}
function perOrario(voci) {
  let ora = null;
  return voci.flatMap(v => {
    const testa = v.inizio !== ora ? [el("p", { class: "ora" }, v.inizio || "Orario da definire")] : [];
    ora = v.inizio;
    return [...testa, scheda(v)];
  });
}
const elencoAnni = anni => anni.length > 1 ? `Anni ${anni.map(numero).join(", ")}` : nomeAnno(anni[0]);

function disegnaLezioni() {
  const g = lezioni(), k = stato.giorno, voci = g[k] || [], h = oggi(), anni = mostrati();
  $("titolo-giorno").textContent = maiuscola((k === h ? "Oggi, " : k === piu(h, 1) ? "Domani, " : "") + dataLunga(k));
  $("oggi").hidden = k === h;
  const conFuoco = $("striscia").contains(document.activeElement), lun = lunedi(k);
  $("striscia").replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const x = piu(lun, i), pieno = (g[x] || []).some(vera);
    return el("button", { type: "button", class: "g" + (pieno ? " pieno" : "") + (x === h ? " ora-oggi" : ""), "aria-current": x === k ? "date" : null, "aria-label": dataLunga(x) + (pieno ? "" : ", nessuna lezione"), onclick: () => vai(x) },
      SETT[(i + 1) % 7].slice(0, 3), el("b", {}, String(daChiave(x).getDate())), el("i"));
  }));
  if (conFuoco) $("striscia").querySelector("[aria-current]").focus();

  const nodi = [];
  if (!anni.length) nodi.push(el("p", { class: "tutto" }, `L'orario del ${nomeAnno(pref.anno)} non è nel documento della segreteria.`));
  else {
    // Vacanze, AFP e sospensioni: una riga sola, con gli anni se non vale per tutti
    const intere = {};
    for (const v of voci) if (v.tipo === "tutto") (intere[v.testo] ||= new Set()).add(v.anno);
    for (const [testo, chi] of Object.entries(intere)) nodi.push(el("p", { class: "tutto" }, (chi.size < anni.length ? elencoAnni([...chi]) + ": " : "") + testo));
    nodi.push(...perOrario(voci.filter(v => v.tipo === "lezione")));
    for (const v of voci) if (v.tipo === "avviso") nodi.push(el("p", { class: "nota" }, `Nota nel foglio del ${nomeAnno(v.anno)}${v.inizio ? `, ${v.inizio}–${v.fine}` : ""}: ${v.testo}`));
    const pronte = anni.some(a => stato.orari[a]);
    if (!pronte) nodi.push(el("p", { class: "tutto" }, stato.caricando ? "Leggo l'orario…" : "Orario non disponibile."));
    else if (!nodi.length) nodi.push(el("p", { class: "tutto" }, "Nessuna lezione"));
    if (pronte && !voci.some(vera)) {
      const poi = Object.keys(g).sort().find(x => x > k && g[x].some(vera));
      if (poi) { const v = g[poi].find(vera); nodi.push(el("button", { type: "button", class: "link", onclick: () => vai(poi) }, `Prossima lezione: ${dataLunga(poi)}, ${v.inizio}`)); }
    }
  }
  $("giorno").replaceChildren(...nodi);
}
function vai(k) { stato.giorno = k; disegnaLezioni(); }
function passo(n) {
  const g = lezioni();
  let k = piu(stato.giorno, n);
  while (festivo(k) && !(g[k] || []).length) k = piu(k, n);
  vai(k);
}

/* ---------- esami ---------- */
function disegnaEsami() {
  const h = oggi(), tutti = stato.esami || [], nodi = [];
  const miei = tutti.filter(e => pref.anno === "tutto" || e.anno === pref.anno).sort((a, b) => (a.data + a.inizio).localeCompare(b.data + b.inizio));
  const perGiorno = x => Object.entries(Object.groupBy ? Object.groupBy(x, e => e.data) : x.reduce((o, e) => ((o[e.data] ||= []).push(e), o), {}))
    .flatMap(([k, voci]) => [el("h3", {}, maiuscola((k === h ? "Oggi, " : "") + dataLunga(k))), ...perOrario(voci)]);
  const futuri = miei.filter(e => e.data >= h), passati = miei.filter(e => e.data < h);
  nodi.push(...perGiorno(futuri));
  if (!futuri.length) nodi.push(el("p", { class: "tutto" }, stato.esami ? "Nessun esame in arrivo nel foglio" + (pref.anno === "tutto" ? "." : ` per il ${nomeAnno(pref.anno)}.`) : stato.caricando ? "Leggo gli esami…" : "Esami non disponibili."));
  // Un esame senza anno non deve sparire in silenzio quando si filtra
  const ignoti = tutti.filter(e => !e.anno && e.data >= h).length;
  if (pref.anno !== "tutto" && ignoti) nodi.push(el("button", { type: "button", class: "link", onclick: () => scegliAnno("tutto") }, ignoti === 1 ? "C'è 1 esame senza anno indicato: guarda in Tutto" : `Ci sono ${ignoti} esami senza anno indicato: guarda in Tutto`));
  if (passati.length) {
    nodi.push(el("button", { type: "button", class: "link", id: "mostra-passati", "aria-expanded": String(stato.passati), onclick: () => { stato.passati = !stato.passati; disegnaEsami(); $("mostra-passati").focus(); } }, stato.passati ? "Nascondi gli esami passati" : `Mostra gli esami passati (${passati.length})`));
    if (stato.passati) nodi.push(...perGiorno(passati));
  }
  $("elenco-esami").replaceChildren(...nodi);
}

/* ---------- avvisi e stato ---------- */
function disegnaAvvisi() {
  const h = oggi(), miei = stato.modifiche.filter(m => m.tipo === "avviso" && m.data <= h && m.fino >= h && (!m.anno || pref.anno === "tutto" || m.anno === pref.anno));
  $("elenco-avvisi").replaceChildren(...(miei.length ? miei.map(a => el("p", { class: "riquadro" }, a.anno && el("b", {}, nomeAnno(a.anno) + ". "), a.nota)) : [el("p", { class: "tutto" }, "Nessun avviso.")]));
  $("richiamo").hidden = !miei.length;
  $("richiamo").textContent = miei.length === 1 ? "C'è 1 avviso" : `Ci sono ${miei.length} avvisi`;
}
function disegnaStato() {
  const err = Object.entries(stato.errori), g = $("guasto");
  const cosa = n => ({ esami: "gli esami", modifiche: "avvisi e modifiche degli studenti" })[n] || `le lezioni del ${nomeAnno(n.slice(8))}`;
  g.hidden = !err.length;
  if (err.length) {
    const quando = Math.min(...err.map(([n]) => stato.letto[n] || Infinity)), nomi = err.map(([n]) => cosa(n));
    g.replaceChildren(`Non riesco ad aggiornare ${nomi.length > 1 ? nomi.slice(0, -1).join(", ") + " e " + nomi.at(-1) : nomi[0]}.`,
      isFinite(quando) ? ` Vedi i dati del ${new Date(quando).toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. ` : " ",
      el("button", { type: "button", class: "link", onclick: carica }, "Riprova"));
  }
  const q = Math.min(...["esami", ...mostrati().map(a => "lezioni-" + a)].map(n => stato.letto[n] || Infinity));
  $("stato").textContent = isFinite(q) ? `Letto dai fogli ${chiave(new Date(q)) === oggi() ? "alle" : "il " + dataLunga(chiave(new Date(q))) + " alle"} ${new Date(q).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}` : "";
}
function disegna() { disegnaLezioni(); disegnaEsami(); disegnaAvvisi(); disegnaStato(); }

/* ---------- comandi ---------- */
const VOCI = [...NUMERI.map(a => [a, String(numero(a)), nomeAnno(a)]), ["tutto", "Tutto", "Tutti gli anni"]];
$("anno").append(...VOCI.map(([v, t]) => el("option", { value: v }, t)));
$("anni").append(...VOCI.map(([v, t, nome]) => el("button", { type: "button", "data-a": v, "aria-label": nome, onclick: () => scegliAnno(v) }, t)));
function segnaAnno() {
  $("anno").value = pref.anno;
  for (const b of $("anni").children) b.setAttribute("aria-pressed", String(b.dataset.a === pref.anno));
}
function scegliAnno(a) { pref.anno = a; salva(); segnaAnno(); stato.caricando = true; disegna(); carica(); }
$("anno").onchange = e => scegliAnno(e.target.value);

function segnaScheda() {
  document.body.dataset.scheda = pref.scheda;
  for (const b of $("schede").children) b.setAttribute("aria-pressed", String(b.dataset.s === pref.scheda));
}
for (const b of $("schede").children) b.onclick = () => { pref.scheda = b.dataset.s; salva(); segnaScheda(); scrollTo(0, 0); };

$("oggi").onclick = () => { vai(oggi()); $("dopo").focus({ preventScroll: true }); };
$("prima").onclick = () => passo(-1);
$("dopo").onclick = () => passo(1);
$("richiamo").onclick = () => $("avvisi").scrollIntoView();

// Dito verso sinistra o destra: giorno dopo o giorno prima
let tocco = null;
$("giorno").addEventListener("touchstart", e => { tocco = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$("giorno").addEventListener("touchend", e => {
  if (!tocco) return;
  const x = e.changedTouches[0].clientX - tocco[0], y = e.changedTouches[0].clientY - tocco[1];
  tocco = null;
  if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) passo(x < 0 ? 1 : -1);
}, { passive: true });

function aspetto() {
  const scuro = document.documentElement.dataset.theme === "dark";
  $("tema").setAttribute("aria-label", scuro ? "Passa al tema chiaro" : "Passa al tema scuro");
  $("tema").innerHTML = scuro
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>';
}
$("tema").onclick = () => { const r = document.documentElement; pref.tema = r.dataset.theme = r.dataset.theme === "dark" ? "light" : "dark"; salva(); aspetto(); };

/* ---------- avvio ---------- */
$("f-orario").href = DATI.orario + "/pubhtml";
$("f-aule").href = `${DATI.aule}/pubhtml?gid=${DATI.auleGid}&single=true`;
aspetto(); segnaAnno(); segnaScheda(); dallaMemoria(); disegna(); carica();
setInterval(() => { if (!document.hidden) carica(); }, OGNI);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - (stato.letto.esami || 0) > OGNI) carica(); });
// In prova, le modifiche fatte nella pagina admin compaiono subito
if (Archivio.prova) addEventListener("storage", e => { if (e.key === "prova-modifiche") carica(); });
