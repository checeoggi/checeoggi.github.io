"use strict";
// Dati tutti inventati, per provare la webapp con una sessione piena. Usato solo da simulazione.html al posto di dati.js.
// Il giorno di "oggi" è finto: cambialo qui (anno, mese da 0 a 11, giorno, ore, minuti).
const VERA = Date, AVVIO = VERA.now(), FINTO_OGGI = new VERA(2026, 11, 9, 8, 20).getTime();
window.Date = class extends VERA {
  constructor(...a) { if (a.length) super(...a); else super(FINTO_OGGI + VERA.now() - AVVIO); }
  static now() { return FINTO_OGGI + VERA.now() - AVVIO; }
};

window.DATI = {
  orario: "finto", aule: "finto", auleGid: 0, servizio: { url: "", chiave: "" },
  anni: { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 },
  annoEsame: { A1: "I", A2: "II", A3: "III", A4: "IV", A5: "V", A6: "VI" }
};

const Simulazione = (() => {
  // Per ogni anno: aula, poi da lunedì a venerdì [inizio, mezz'ore, materia, docente]
  const CORSI = {
    I: ["Aula Girasole - Edificio Blu", [[9, 4, "Diritto privato", "Prof.ssa Elsa Quadrifoglio"], [14, 4, "Storia del diritto", "Prof. Ugo Nebbiolo"]], [[11, 4, "Diritto privato", "Prof.ssa Elsa Quadrifoglio"]], [[9, 4, "Filosofia del diritto", "Prof. Ivo Lanterna"], [11, 4, "Storia del diritto", "Prof. Ugo Nebbiolo"]], [[10, 6, "Diritto costituzionale", "Prof.ssa Mina Tramontana"]], []],
    II: ["Aula Papavero - Edificio Verde", [[9, 8, "Laboratorio di progettazione", "Prof. Leo Mattonella"]], [[14, 6, "Storia dell'architettura", "Prof.ssa Ada Colonnato"]], [[11, 4, "Disegno tecnico", "Prof. Pio Righello"]], [[9, 4, "Storia dell'architettura", "Prof.ssa Ada Colonnato"]], [[9, 8, "Laboratorio di progettazione", "Prof. Leo Mattonella"]]],
    III: ["Aula Pixel - Edificio Rosso", [[11, 4, "Basi di dati", "Prof.ssa Zoe Tabella"]], [[9, 4, "Reti di calcolatori", "Prof. Nino Cavetti"], [11, 4, "Basi di dati", "Prof.ssa Zoe Tabella"]], [[9, 4, "Programmazione", "Prof. Aldo Parentesi"], [14, 4, "Reti di calcolatori", "Prof. Nino Cavetti"]], [[14, 6, "Programmazione", "Prof. Aldo Parentesi"]], [[10, 4, "Sicurezza informatica", "Prof.ssa Iris Lucchetti"]]],
    IV: ["Aula Bussola - Edificio Giallo", [[14, 4, "Marketing", "Prof.ssa Gilda Vetrina"]], [[9, 6, "Economia aziendale", "Prof. Rino Salvadanaio"]], [[14, 6, "Marketing", "Prof.ssa Gilda Vetrina"]], [[11, 4, "Statistica", "Prof. Omar Campione"]], [[9, 4, "Statistica", "Prof. Omar Campione"]]],
    V: ["Aula Calamaio - Edificio Bianco", [[10, 4, "Letteratura italiana", "Prof. Dino Endecasillabo"]], [], [[9, 4, "Linguistica", "Prof.ssa Lia Vocale"], [15, 4, "Letteratura italiana", "Prof. Dino Endecasillabo"]], [[9, 6, "Filologia", "Prof. Elio Pergamena"]], [[11, 4, "Linguistica", "Prof.ssa Lia Vocale"]]],
    VI: ["Aula Ingranaggio - Edificio Grigio", [[9, 6, "Costruzione di macchine", "Prof. Ettore Bullone"]], [[14, 6, "Robotica", "Prof.ssa Rita Sensore"]], [[10, 4, "Robotica", "Prof.ssa Rita Sensore"]], [], [[9, 6, "Costruzione di macchine", "Prof. Ettore Bullone"]]]
  };
  // Esami: [giorno di dicembre, ora, codice dell'anno, materia, docente, corso di studio, aula]
  const ESAMI = [
    [1, "09:00", "A1", "Botanica generale", "Flora Ortensia", "Scienze naturali", "Aula Papavero - Edificio Verde"],
    [2, "14:30", "A3", "Sociologia dei media", "Gigi Antenna", "Scienze della comunicazione", "Aula Pixel - Edificio Rosso"],
    [3, "09:30", "A5", "Archeologia classica", "Tito Anfora", "Beni culturali", "Aula Calamaio - Edificio Bianco"],
    [4, "10:00", "A2", "Geometria", "Bice Compasso", "Matematica", "Aula Bussola - Edificio Giallo"],
    [7, "15:00", "A6", "Impianti elettrici", "Volta Scintilla", "Ingegneria elettrica", "Aula Ingranaggio - Edificio Grigio"],
    [9, "09:00", "A1", "Diritto romano", "Livia Pandette", "Giurisprudenza", "Aula Magna - Edificio Blu"],
    [9, "09:00", "A3", "Algoritmi", "Ciro Grafo", "Informatica", "Aula Pixel - Edificio Rosso"],
    [9, "14:00", "A4", "Macroeconomia", "Nora Bilancia", "Economia", "Aula Bussola - Edificio Giallo"],
    [10, "09:30", "A2", "Urbanistica", "Remo Piazza", "Architettura", "Aula Papavero - Edificio Verde"],
    [10, "11:00", "A5", "Letteratura francese", "Colette Baguette", "Lingue", "Aula Calamaio - Edificio Bianco"],
    [11, "08:30", "A6", "Aerodinamica", "Icaro Ventoso", "Ingegneria aerospaziale", "Aula Ingranaggio - Edificio Grigio"],
    [14, "10:00", "A1", "Pedagogia generale", "Emma Lavagna", "Scienze dell'educazione", "Aula Girasole - Edificio Blu"],
    [15, "09:00", "A4", "Teoria dell'allenamento", "Bruno Staffetta", "Scienze motorie", "Palestra - Edificio Verde"],
    [16, "", "A2", "Armonia", "Clara Semicroma", "Musicologia", "Aula da definire"],
    [17, "15:30", "", "Storia del cinema", "Fede Pellicola", "Dams", "Aula Magna - Edificio Blu"],
    [18, "09:00", "A3", "Viticoltura", "Gino Barrique", "Agraria", "Aula Papavero - Edificio Verde"],
    [21, "10:30", "A5", "Astrofisica", "Stella Cometa", "Fisica", "Aula Bussola - Edificio Giallo"]
  ];
  const MODIFICHE = [
    { id: "s1", tipo: "modifica", anno: "III", data: "2026-12-09", fino: null, inizio: "09:00", titolo: "Programmazione", cambia: { inizio: "10:00", fine: "12:00", aula: "Aula Magna, Edificio Blu" }, nota: "l'aula Pixel è occupata da un esame" },
    { id: "s2", tipo: "annulla", anno: "I", data: "2026-12-09", fino: null, inizio: "11:00", titolo: "Storia del diritto", cambia: {}, nota: "docente fuori sede" },
    { id: "s3", tipo: "aggiungi", anno: "I", data: "2026-12-11", fino: null, inizio: "09:00", titolo: "Storia del diritto", cambia: { fine: "11:00", docente: "Prof. Ugo Nebbiolo", aula: "Aula Girasole, Edificio Blu" }, nota: "recupero del 9 dicembre" },
    { id: "s4", tipo: "avviso", anno: "III", data: "2026-12-07", fino: "2026-12-11", inizio: null, titolo: null, cambia: {}, nota: "Le lezioni di Reti di calcolatori iniziano con 15 minuti di ritardo." },
    { id: "s5", tipo: "avviso", anno: null, data: "2026-12-01", fino: "2026-12-22", inizio: null, titolo: null, cambia: {}, nota: "La biblioteca resta aperta fino alle 22 per tutta la sessione." }
  ];

  const nota = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // Stesso formato del foglio vero, così si prova anche la lettura
  function orario(anno) {
    const [aula, ...settimana] = CORSI[anno];
    let righe = `<tr><td>${aula}</td></tr><tr><td></td><td></td><td>08:00</td></tr>`;
    for (let g = new VERA(2026, 10, 30); g <= new VERA(2026, 11, 22); g.setDate(g.getDate() + 1)) {
      const s = g.getDay();
      if (!s || s === 6) continue;
      let celle = "", dove = 0;
      if (g.getMonth() === 11 && g.getDate() === 8) celle = '<td colspan="24">Festa</td>';
      else {
        for (const [ora, mezze, titolo, chi] of settimana[s - 1]) {
          const da = (ora - 8) * 2;
          celle += "<td></td>".repeat(da - dove) + `<td colspan="${mezze}">${nota(titolo)} (${chi})</td>`;
          dove = da + mezze;
        }
        celle += "<td></td>".repeat(24 - dove);
      }
      righe += `<tr><td>${SETT[s]} ${g.getDate()} ${MESI[g.getMonth()]} ${g.getFullYear()}</td><td></td>${celle}</tr>`;
    }
    return `<table><tbody>${righe}</tbody></table>`;
  }
  const esami = () => ["Data,Docente,Attività,Aula", ...ESAMI.map(([g, ora, cod, che, chi, corso, aula]) => `${g}/12/2026 ${ora},${chi} - ${corso},${cod ? `[${cod}] ` : ""}${che},${aula}`)].join("\n");

  return {
    // Da chiamare dopo comune.js: niente rete e niente memoria del browser, così i dati veri non si mescolano
    attiva() {
      const cassetto = { "prova-modifiche": MODIFICHE };
      memoria.leggi = k => cassetto[k] ?? null;
      memoria.scrivi = (k, v) => { cassetto[k] = v; };
      window.prendi = async url => {
        const m = url.match(/headers=false&gid=(\d)/);
        return m ? orario(NUMERI[m[1] - 1]) : esami();
      };
    }
  };
})();
