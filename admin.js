"use strict";
const ERRORI = {
  rete: "Non riesco a collegarmi. Controlla la connessione e riprova.",
  sessione: "L'accesso è scaduto. Entra di nuovo.",
  permesso: "Questo account non può modificare l'orario.",
  credenziali: "Email o password non corrette.",
  troppi: "Troppi tentativi. Aspetta qualche minuto e riprova.",
  doppione: "C'è già una modifica per questa lezione, forse di un altro admin. Ricarica la pagina.",
  dati: "Il servizio ha rifiutato questi dati. Controlla i campi e riprova."
};
const spiega = e => ERRORI[e.tipo] || (e.message === "formato" ? "Il foglio della segreteria è cambiato e non riesco a leggerlo." : ERRORI.rete);

let modifiche = [], orario = null, anno = "", giorno = oggi(), giro = 0;

/* ---------- messaggi ---------- */
function esito(testo, sbagliato = false, azione) {
  $("esito").className = sbagliato ? "sbaglio" : "";
  $("esito").replaceChildren(testo, ...(azione ? [" ", el("button", { type: "button", onclick: azione[1] }, azione[0])] : []));
}
function guasto(e) {
  if (e.tipo === "sessione") { $("finestra").close(); mostra(false); }
  esito(spiega(e), true);
}

/* ---------- accesso ---------- */
function mostra(dentro) {
  $("titolo-pagina").textContent = dentro ? "Modifica l'orario" : "Accedi";
  $("accesso").hidden = dentro; $("lavoro").hidden = !dentro;
  $("esci").hidden = !dentro || Archivio.prova;
}
$("accesso").onsubmit = async ev => {
  ev.preventDefault();
  const f = ev.target, b = f.querySelector("button"), s = f.querySelector(".sbaglio");
  if (!f.reportValidity()) return;
  s.textContent = ""; b.disabled = true;
  try {
    await Archivio.entra(f.email.value.trim(), f.password.value);
    if (!await Archivio.autorizzato()) { await Archivio.esci(); throw Object.assign(new Error(), { tipo: "permesso" }); }
    f.reset(); esito(""); mostra(true); await apri();
  } catch (e) { s.textContent = spiega(e); } finally { b.disabled = false; }
};
$("esci").onclick = async () => { await Archivio.esci(); mostra(false); esito("Sei uscito."); };

/* ---------- dati ---------- */
async function apri() {
  const mio = ++giro;
  esito("Leggo l'orario…");
  try {
    const [m, html] = await Promise.all([Archivio.leggi(), prendi(urlOrario(anno))]);
    if (mio !== giro) return;
    modifiche = m; orario = leggiOrario(html);
    esito(""); disegna();
  } catch (e) { if (mio === giro) { $("lezioni").replaceChildren(); esito(spiega(e), true, ["Riprova", apri]); } }
}
async function rileggi() { modifiche = await Archivio.leggi(); disegna(); }
async function togli(m, testo) {
  try {
    await Archivio.elimina(m.id); await rileggi();
    esito(testo, false, ["Rimetti", async () => {
      const { id, ...senza } = m;
      try { await Archivio.salva(Archivio.prova ? m : senza); await rileggi(); esito("Rimessa."); } catch (e) { guasto(e); }
    }]);
  } catch (e) { guasto(e); }
}

/* ---------- elenco ---------- */
const bottone = (t, f, nome) => el("button", { type: "button", class: "secondaria", onclick: f, "aria-label": nome }, t);
function rigaLezione(v) {
  return el("article", { class: "scheda" + (v.annullata ? " annullata" : "") },
    el("div", {},
      v.mod && el("p", { class: "mod" }, v.mod + (v.nota ? `: ${v.nota}` : "")),
      el("h4", {}, v.titolo),
      el("p", { class: "ore" }, `${v.inizio}–${v.fine}`),
      v.aula && el("p", { class: "aula" }, v.aula),
      v.docente && el("p", {}, v.docente),
      v.prima && el("p", {}, `Nel foglio ufficiale: ${v.prima}`),
      el("div", { class: "azioni" },
        !v.annullata && bottone("Modifica", () => moduloLezione(v), `Modifica ${v.titolo} delle ${v.inizio}`),
        !v.m && bottone("Annulla lezione", () => moduloAnnulla(v), `Annulla ${v.titolo} delle ${v.inizio}`),
        v.m && bottone(v.mod === "Aggiunta" ? "Elimina" : "Torna al foglio ufficiale", () => togli(v.m, v.mod === "Aggiunta" ? "Lezione eliminata." : "Tornata come nel foglio ufficiale.")))),
    bollo(v.anno));
}
function disegna() {
  if (!orario) return;
  const g = unisci(orario, modifiche, anno), voci = g[giorno] || [];
  $("giorno").value = giorno;
  $("titolo-giorno").textContent = maiuscola(dataLunga(giorno));
  const nodi = voci.map(v => v.tipo === "lezione" ? rigaLezione(v) : el("p", { class: "nota" }, v.testo));
  $("lezioni").replaceChildren(...(nodi.length ? nodi : [el("p", { class: "tutto" }, "Nessuna lezione in questo giorno.")]));

  // Modifiche che non hanno più effetto perché la segreteria ha cambiato il foglio
  const viste = new Set(Object.values(g).flat().map(v => v.m?.id).filter(Boolean));
  const perse = modifiche.filter(m => m.anno === anno && m.tipo !== "avviso" && !viste.has(m.id));
  $("controllare").hidden = !perse.length;
  $("controllare").querySelector("div").replaceChildren(...perse.map(m => el("article", { class: "scheda" }, el("div", {},
    el("h4", {}, m.titolo), el("p", {}, `${maiuscola(dataLunga(m.data))}, ${m.inizio}`),
    el("p", {}, m.tipo === "aggiungi" ? "Ora è anche nel foglio ufficiale, quindi la tua aggiunta non serve più." : "Il foglio ufficiale è cambiato e questa modifica non viene più mostrata."),
    el("div", { class: "azioni" }, bottone("Elimina modifica", () => togli(m, "Modifica eliminata.")))))));

  const avvisi = modifiche.filter(m => m.tipo === "avviso").sort((a, b) => a.data.localeCompare(b.data));
  $("avvisi").hidden = !avvisi.length;
  $("avvisi").querySelector("div").replaceChildren(...avvisi.map(a => el("article", { class: "scheda" }, el("div", {},
    el("h4", {}, a.nota), el("p", {}, `${a.anno ? nomeAnno(a.anno) : "Tutti gli anni"}, da ${dataLunga(a.data)} a ${dataLunga(a.fino)}${a.fino < oggi() ? " (scaduto)" : ""}`),
    el("div", { class: "azioni" }, bottone("Modifica", () => moduloAvviso(a), "Modifica avviso"), bottone("Elimina", () => togli(a, "Avviso eliminato."), "Elimina avviso"))))));

  const lez = Object.values(orario.giorni).flat().filter(v => v.tipo === "lezione");
  const elenco = (id, x) => $(id).replaceChildren(...[...new Set(x.filter(Boolean))].sort().map(value => el("option", { value })));
  elenco("l-materie", lez.map(v => v.titolo)); elenco("l-docenti", lez.map(v => v.docente)); elenco("l-aule", [orario.aula, ...lez.map(v => v.aula)]);
}

/* ---------- finestra di modifica ---------- */
const campo = (nome, testo, tipo, valore, altro = {}) => el("label", {}, testo + " ", el("input", { name: nome, type: tipo, value: valore || "", ...altro }));
let alSalva = null;
function apriFinestra({ titolo, testo = "", campi, salva = "Salva", fatto }) {
  $("f-titolo").textContent = titolo;
  $("f-spiega").textContent = testo; $("f-spiega").hidden = !testo;
  $("f-campi").replaceChildren(...campi);
  $("f-salva").textContent = salva; $("f-salva").disabled = false;
  $("modulo").querySelector(".sbaglio").textContent = "";
  alSalva = fatto;
  $("finestra").showModal();
}
$("f-chiudi").onclick = () => $("finestra").close();
$("modulo").onsubmit = async ev => {
  ev.preventDefault();
  const s = $("modulo").querySelector(".sbaglio"), v = Object.fromEntries([...new FormData($("modulo"))].map(([k, x]) => [k, pulisci(x)]));
  s.textContent = ""; $("f-salva").disabled = true;
  try {
    const problema = await alSalva(v);
    if (problema) { s.textContent = problema; return; }
    $("finestra").close();
    await rileggi();
    esito(Archivio.prova ? "Salvato in questo browser." : "Salvato. Gli studenti lo vedono entro 5 minuti.");
  } catch (e) { if (e.tipo === "sessione") guasto(e); else s.textContent = spiega(e); } finally { $("f-salva").disabled = false; }
};

function moduloLezione(v) {
  const da = v || { inizio: "09:00", fine: "11:00", aula: orario.aula };
  let avvisato = "";
  apriFinestra({
    titolo: v ? "Modifica lezione" : "Aggiungi lezione", testo: nomeAnno(anno),
    campi: [
      campo("titolo", "Materia", "text", da.titolo, { list: "l-materie", maxlength: 200, required: "" }),
      campo("data", "Giorno", "date", giorno, { required: "" }),
      el("div", { class: "coppia" }, campo("inizio", "Inizio", "time", da.inizio, { required: "" }), campo("fine", "Fine", "time", da.fine, { required: "" })),
      campo("aula", "Aula", "text", da.aula, { list: "l-aule", maxlength: 200 }),
      campo("docente", "Docente", "text", da.docente, { list: "l-docenti", maxlength: 200 }),
      campo("nota", "Nota per gli studenti (facoltativa)", "text", v?.m ? v.nota : "", { maxlength: 500, placeholder: "Recupero, aula confermata…" })
    ],
    async fatto(x) {
      if (!x.titolo) return "Scrivi la materia.";
      if (!x.data) return "Scegli il giorno.";
      if (!x.inizio || !x.fine) return "Indica inizio e fine.";
      if (x.fine <= x.inizio) return "La fine deve essere dopo l'inizio.";
      const altra = (unisci(orario, modifiche, anno)[x.data] || []).find(o => o.tipo === "lezione" && !o.annullata && !(v && x.data === giorno && o.inizio === v.inizio && o.titolo === v.titolo) && o.inizio < x.fine && x.inizio < o.fine);
      const quando = x.data + x.inizio + x.fine;
      if (altra && avvisato !== quando) { avvisato = quando; $("f-salva").textContent = "Salva comunque"; return `In quell'orario c'è già ${altra.titolo}, ${altra.inizio}–${altra.fine}.`; }
      const dopo = { data: x.data, inizio: x.inizio, fine: x.fine, titolo: x.titolo, docente: x.docente, aula: x.aula };
      if (v?.uff) {
        const cambia = Object.fromEntries(Object.entries(dopo).filter(([k, y]) => y !== (v.uff[k] || "")));
        if (!Object.keys(cambia).length && !x.nota) return "Non hai cambiato niente rispetto al foglio ufficiale.";
        await Archivio.salva({ id: v.m?.id, tipo: "modifica", anno, data: v.uff.data, fino: null, inizio: v.uff.inizio, titolo: v.uff.titolo, cambia, nota: x.nota });
      } else {
        await Archivio.salva({ id: v?.m.id, tipo: "aggiungi", anno, data: x.data, fino: null, inizio: x.inizio, titolo: x.titolo, cambia: { fine: x.fine, docente: x.docente, aula: x.aula }, nota: x.nota });
      }
      giorno = x.data;
    }
  });
  $("modulo").titolo.onchange = e => {
    const nota = Object.values(orario.giorni).flat().find(o => o.tipo === "lezione" && o.titolo === e.target.value);
    if (nota && !$("modulo").docente.value) $("modulo").docente.value = nota.docente;
  };
}

function moduloAnnulla(v) {
  apriFinestra({
    titolo: "Annulla lezione", salva: "Annulla lezione", testo: `${v.titolo}, ${dataLunga(giorno)}, ${v.inizio}–${v.fine}. Resta visibile, barrata.`,
    campi: [campo("nota", "Motivo (facoltativo)", "text", "", { maxlength: 500, placeholder: "Docente assente" })],
    fatto: async x => { await Archivio.salva({ tipo: "annulla", anno, data: v.uff.data, fino: null, inizio: v.uff.inizio, titolo: v.uff.titolo, cambia: {}, nota: x.nota }); }
  });
}
function moduloAvviso(a) {
  const chi = el("select", { name: "anno" }, el("option", { value: "" }, "Tutti gli anni"), ...Object.keys(DATI.anni).map(k => el("option", { value: k }, nomeAnno(k))));
  chi.value = a ? a.anno || "" : anno;
  apriFinestra({
    titolo: a ? "Modifica avviso" : "Scrivi avviso", salva: a ? "Salva" : "Pubblica avviso",
    campi: [
      el("label", {}, "Testo ", el("textarea", { name: "nota", rows: 4, maxlength: 500, required: "" }, a?.nota || "")),
      el("label", {}, "Per chi ", chi),
      el("div", { class: "coppia" }, campo("data", "Dal", "date", a?.data || oggi(), { required: "" }), campo("fino", "Al", "date", a?.fino || piu(oggi(), 7), { required: "" }))
    ],
    async fatto(x) {
      if (!x.nota) return "Scrivi il testo dell'avviso.";
      if (!x.data || !x.fino) return "Scegli le due date.";
      if (x.fino < x.data) return "La data finale viene prima di quella iniziale.";
      await Archivio.salva({ id: a?.id, tipo: "avviso", anno: x.anno || null, data: x.data, fino: x.fino, inizio: "", titolo: "", cambia: {}, nota: x.nota });
    }
  });
}

/* ---------- avvio ---------- */
const scelto = memoria.leggi("preferenze")?.anno;
anno = DATI.anni[scelto] ? scelto : "III";
$("anno").append(...Object.keys(DATI.anni).map(a => el("option", { value: a }, nomeAnno(a))));
$("anno").value = anno;
$("anno").onchange = e => { anno = e.target.value; orario = null; $("lezioni").replaceChildren(); apri(); };
const vaiA = k => { if (k) { giorno = k; disegna(); } };
$("giorno").onchange = e => vaiA(e.target.value);
$("ieri").onclick = () => vaiA(piu(giorno, -1));
$("domani").onclick = () => vaiA(piu(giorno, 1));
$("aggiungi").onclick = () => orario && moduloLezione();
$("avvisa").onclick = () => orario && moduloAvviso();
$("prova").hidden = !Archivio.prova;
(async () => {
  try {
    const dentro = await Archivio.autorizzato();
    mostra(dentro);
    if (dentro) await apri();
  } catch (e) { mostra(false); if (e.tipo !== "sessione") esito(spiega(e), true); }
})();
