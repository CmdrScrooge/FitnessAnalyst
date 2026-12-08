"use strict";
/* OneDrive-Sicherung ueber Microsoft Graph (OAuth2-Code-Flow mit PKCE, ohne Server).
   Datei: OneDrive/Apps/<App-Name>/fitness-sicherung.json (App-Ordner, Berechtigung Files.ReadWrite.AppFolder).
   Benoetigt eine kostenlose App-Registrierung (Client-ID), Plattform "Single-Page-Anwendung",
   Weiterleitungs-URI = Adresse der App (siehe Tab "Daten"). */
const OD = (() => {
  const AUTH = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
  const GRAPH = "https://graph.microsoft.com/v1.0/me/drive/special/approot:/fitness-sicherung.json:/content";
  const SCOPE = "Files.ReadWrite.AppFolder offline_access";
  let store = null;          // { get(k), set(k,v) } wird von app.js gesetzt

  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, "");
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  async function challenge(v) { return b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))); }

  async function form(body) {
    const r = await fetch(AUTH + "/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || "Token-Fehler"), { auth: true });
    return { access: j.access_token, refresh: j.refresh_token || null, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  }

  return {
    init(s) { store = s; },
    redirectUri,
    async clientId() { return (await store.get("od_client")) || ""; },
    async setClientId(v) { await store.set("od_client", (v || "").trim()); },
    async connected() { return !!(await store.get("od_tok")); },

    /** Weiterleitung zur Microsoft-Anmeldung. */
    async login() {
      const cid = await this.clientId(); if (!cid) throw new Error("Keine Client-ID eingetragen.");
      const verifier = rand(48), state = rand(12);
      localStorage.setItem("od_pkce", JSON.stringify({ verifier, state }));
      const q = new URLSearchParams({ client_id: cid, response_type: "code", redirect_uri: redirectUri(), response_mode: "query", scope: SCOPE,
        code_challenge: await challenge(verifier), code_challenge_method: "S256", state, prompt: "select_account" });
      location.href = AUTH + "/authorize?" + q;
    },

    /** Beim Start aufrufen: nimmt ?code=... nach der Anmeldung entgegen. Gibt Statustext oder null zurueck. */
    async handleRedirect() {
      const p = new URLSearchParams(location.search);
      if (!p.has("code") && !p.has("error")) return null;
      history.replaceState(null, "", location.pathname);
      let saved = null; try { saved = JSON.parse(localStorage.getItem("od_pkce") || "null"); localStorage.removeItem("od_pkce"); } catch (_) { /* ignore */ }
      if (p.has("error")) return "Anmeldung abgebrochen: " + (p.get("error_description") || p.get("error"));
      if (!saved || saved.state !== p.get("state")) return "Anmeldung abgelehnt (State stimmt nicht).";
      const tok = await form({ client_id: await this.clientId(), grant_type: "authorization_code", code: p.get("code"), redirect_uri: redirectUri(),
        code_verifier: saved.verifier, scope: SCOPE });
      await store.set("od_tok", tok);
      return "OneDrive verbunden.";
    },

    async token() {
      let tok = await store.get("od_tok"); if (!tok) throw Object.assign(new Error("Nicht mit OneDrive verbunden."), { auth: true });
      if (tok.exp - 60000 > Date.now()) return tok.access;
      if (!tok.refresh) throw Object.assign(new Error("Anmeldung abgelaufen."), { auth: true });
      try {
        const n = await form({ client_id: await this.clientId(), grant_type: "refresh_token", refresh_token: tok.refresh, scope: SCOPE });
        tok = { access: n.access, refresh: n.refresh || tok.refresh, exp: n.exp }; await store.set("od_tok", tok); return tok.access;
      } catch (e) { throw Object.assign(new Error("Anmeldung abgelaufen."), { auth: true }); }
    },

    async upload(obj) {
      const access = await this.token();
      const r = await fetch(GRAPH, { method: "PUT", headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" }, body: JSON.stringify(obj) });
      if (r.status === 401) throw Object.assign(new Error("Anmeldung abgelaufen."), { auth: true });
      if (!r.ok) throw new Error("OneDrive-Fehler " + r.status);
      return true;
    },

    async download() {
      const access = await this.token();
      const r = await fetch(GRAPH, { headers: { Authorization: "Bearer " + access } });
      if (r.status === 404) throw new Error("Noch keine Sicherung in OneDrive.");
      if (r.status === 401) throw Object.assign(new Error("Anmeldung abgelaufen."), { auth: true });
      if (!r.ok) throw new Error("OneDrive-Fehler " + r.status);
      return r.json();
    },

    async disconnect() { await store.set("od_tok", null); },
  };
})();
