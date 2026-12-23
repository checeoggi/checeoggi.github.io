"use strict";
// Dove stanno le modifiche degli admin. Senza servizio configurato in dati.js restano in questo browser (prova).
const Archivio = (() => {
  const { url, chiave: key } = DATI.servizio;
  const prova = !url, CAMPI = "id,tipo,anno,data,fino,inizio,titolo,cambia,nota";
  const adesso = () => (window.OROLOGIO || Date).now();
  const errore = tipo => Object.assign(new Error(tipo), { tipo });

  if (prova) {
    const tutte = () => memoria.leggi("prova-modifiche") || [];
    return {
      prova, leggi: async () => tutte(),
      async salva(m) {
        const v = { ...m, id: m.id || crypto.randomUUID() };
        memoria.scrivi("prova-modifiche", [...tutte().filter(x => x.id !== v.id), v]);
        return v;
      },
      async elimina(id) { memoria.scrivi("prova-modifiche", tutte().filter(x => x.id !== id)); },
      autorizzato: async () => true, entra: async () => {}, esci: async () => {}
    };
  }

  let sessione = memoria.leggi("sessione-admin");
  const tieni = s => {
    sessione = s && { token: s.access_token, rinnovo: s.refresh_token, scade: adesso() + s.expires_in * 1000 };
    if (sessione) memoria.scrivi("sessione-admin", sessione); else localStorage.removeItem("sessione-admin");
  };
  async function chiedi(percorso, { metodo = "GET", corpo, token, rappresenta } = {}) {
    let r;
    try {
      r = await fetch(url + percorso, {
        method: metodo, credentials: "omit", signal: AbortSignal.timeout(15000), body: corpo && JSON.stringify(corpo),
        headers: { apikey: key, ...(corpo && { "Content-Type": "application/json" }), ...(token && { Authorization: "Bearer " + token }), ...(rappresenta && { Prefer: "return=representation" }) }
      });
    } catch { throw errore("rete"); }
    const testo = await r.text();
    let dati = null;
    try { dati = testo ? JSON.parse(testo) : null; } catch { throw errore("rete"); }
    if (!r.ok) throw errore(r.status === 401 ? "sessione" : r.status === 403 ? "permesso" : r.status === 409 ? "doppione" : r.status === 429 ? "troppi" : r.status >= 500 ? "rete" : "dati");
    return dati;
  }
  async function token() {
    if (!sessione) throw errore("sessione");
    if (sessione.scade < adesso() + 60000) {
      try { tieni(await chiedi("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: sessione.rinnovo } })); }
      catch (e) { if (e.tipo === "rete") throw e; tieni(null); throw errore("sessione"); }
    }
    return sessione.token;
  }
  return {
    prova,
    leggi: () => chiedi(`/rest/v1/modifiche?select=${CAMPI}&order=data`),
    async salva({ id, ...m }) {
      const righe = await chiedi(`/rest/v1/modifiche?select=${CAMPI}` + (id ? `&id=eq.${encodeURIComponent(id)}` : ""), { metodo: id ? "PATCH" : "POST", corpo: m, token: await token(), rappresenta: true });
      if (!righe?.length) throw errore("permesso");
      return righe[0];
    },
    async elimina(id) {
      const righe = await chiedi(`/rest/v1/modifiche?select=id&id=eq.${encodeURIComponent(id)}`, { metodo: "DELETE", token: await token(), rappresenta: true });
      if (!righe?.length) throw errore("permesso");
    },
    async autorizzato() {
      if (!sessione) return false;
      return (await chiedi("/rest/v1/admin?select=user_id", { token: await token() })).length > 0;
    },
    async entra(email, password) {
      try { tieni(await chiedi("/auth/v1/token?grant_type=password", { metodo: "POST", corpo: { email, password } })); }
      catch (e) { throw e.tipo === "dati" || e.tipo === "sessione" ? errore("credenziali") : e; }
    },
    async esci() {
      const t = sessione?.token; tieni(null);
      if (t) await chiedi("/auth/v1/logout", { metodo: "POST", token: t }).catch(() => {});
    }
  };
})();
