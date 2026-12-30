// Cliente mínimo do Supabase (Auth + banco + fotos), sem bibliotecas externas.
(function () {
  "use strict";
  const C = window.PAROQUIA_CONFIG || {};
  const BASE = String(C.SUPABASE_URL || "").replace(/\/+$/, "");
  const KEY = String(C.SUPABASE_KEY || "");
  const BUCKET = "fotos";
  const LS = "paroquia_sessao";
  const configurado = /^https:\/\/[\w.-]+$/.test(BASE) && KEY.length > 20 && !/COLE_AQUI/.test(BASE + KEY);

  let sessao = null;
  try { sessao = JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { sessao = null; }
  const guarda = (s) => {
    sessao = s;
    try { s ? localStorage.setItem(LS, JSON.stringify(s)) : localStorage.removeItem(LS); } catch (e) { /* sem storage */ }
  };

  class ErroApi extends Error {
    constructor(msg, status) { super(msg); this.status = status; }
  }

  function mensagem(data, status) {
    const m = String((data && (data.msg || data.message || data.error_description || data.error)) || "");
    const c = String((data && (data.error_code || data.code)) || "");
    if (c === "invalid_credentials" || /invalid login/i.test(m)) return "E-mail ou senha inválidos.";
    if (c === "over_request_rate_limit" || c === "over_email_send_rate_limit" || status === 429) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    if (c === "same_password") return "A nova senha precisa ser diferente da atual.";
    if (c === "weak_password") return "Senha fraca demais. Use pelo menos 10 caracteres, misturando letras e números.";
    if (status === 401 || /jwt/i.test(m)) return "Sessão expirada.";
    if (status === 403 || /row-level security|permission denied/i.test(m)) return "Sem permissão para esta ação.";
    if (/check constraint/i.test(m)) return "Algum campo está com valor inválido ou grande demais.";
    if (/duplicate key/i.test(m)) return "Esse registro já existe.";
    if (/payload too large|exceeded the maximum/i.test(m) || status === 413) return "Arquivo grande demais (máximo 5 MB).";
    return m || "Erro inesperado (" + status + ").";
  }

  async function bruto(path, opts) {
    if (!configurado) throw new ErroApi("O site ainda não foi configurado (veja o arquivo config.js).", 0);
    opts = opts || {};
    const headers = Object.assign({ apikey: KEY }, opts.headers || {});
    if (opts.auth !== false && sessao && sessao.access_token) headers.Authorization = "Bearer " + (opts.token || sessao.access_token);
    if (opts.token) headers.Authorization = "Bearer " + opts.token;
    if (opts.json !== undefined) { headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(opts.json); }
    let res;
    try { res = await fetch(BASE + path, { method: opts.method || "GET", headers, body: opts.body }); }
    catch (e) { throw new ErroApi("Sem conexão com o servidor. Verifique a internet.", 0); }
    let data = null;
    const txt = await res.text();
    if (txt) { try { data = JSON.parse(txt); } catch (e) { data = { message: txt.slice(0, 200) }; } }
    if (!res.ok) throw new ErroApi(mensagem(data, res.status), res.status);
    return data;
  }

  // Renova o token quando falta pouco para vencer
  let renovando = null;
  async function renova() {
    if (!sessao || !sessao.refresh_token) throw new ErroApi("Sessão expirada.", 401);
    if (!renovando) {
      renovando = bruto("/auth/v1/token?grant_type=refresh_token", { method: "POST", auth: false, json: { refresh_token: sessao.refresh_token } })
        .then((d) => { guarda(normaliza(d)); })
        .catch((e) => { if (e.status === 400 || e.status === 401 || e.status === 403) guarda(null); throw new ErroApi("Sessão expirada.", 401); })
        .finally(() => { renovando = null; });
    }
    return renovando;
  }
  function normaliza(d) {
    return { access_token: d.access_token, refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: ((d.user && d.user.email) || (sessao && sessao.email) || "").toLowerCase() };
  }
  async function req(path, opts) {
    if (sessao && sessao.expires_at - 60 < Date.now() / 1000) await renova();
    try { return await bruto(path, opts); }
    catch (e) {
      if (e.status === 401 && sessao && !(opts && opts.auth === false)) { await renova(); return bruto(path, opts); }
      throw e;
    }
  }

  const Supa = {
    configurado, BASE, ErroApi,
    logado: () => !!(sessao && sessao.access_token),
    email: () => (sessao && sessao.email) || "",

    // ---- banco ----
    rpc: (fn, args) => req("/rest/v1/rpc/" + fn, { method: "POST", json: args || {} }),
    select: (tabela, query) => req("/rest/v1/" + tabela + (query ? "?" + query : "")),
    insert: async (tabela, linha) => {
      const r = await req("/rest/v1/" + tabela, { method: "POST", headers: { Prefer: "return=representation" }, json: linha });
      return Array.isArray(r) ? r[0] : r;
    },
    update: (tabela, filtro, linha) => req("/rest/v1/" + tabela + "?" + filtro, { method: "PATCH", headers: { Prefer: "return=representation" }, json: linha }),
    remove: (tabela, filtro) => req("/rest/v1/" + tabela + "?" + filtro, { method: "DELETE", headers: { Prefer: "return=representation" } }),
    upsert: (tabela, linhas, chave) => req("/rest/v1/" + tabela + "?on_conflict=" + chave,
      { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, json: linhas }),

    // ---- fotos ----
    async enviarFoto(blob, nome) {
      const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[blob.type];
      if (!ext) throw new ErroApi("Use uma imagem JPG, PNG, WEBP ou GIF.", 0);
      if (blob.size > 5 * 1024 * 1024) throw new ErroApi("Arquivo grande demais (máximo 5 MB).", 0);
      const base = String(nome || "foto").replace(/\.[^.]*$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "foto";
      const rnd = Math.random().toString(36).slice(2, 8);
      const caminho = Date.now().toString(36) + "-" + rnd + "-" + base + "." + ext;
      await req("/storage/v1/object/" + BUCKET + "/" + caminho, { method: "POST", body: blob, headers: { "Content-Type": blob.type, "x-upsert": "false" } });
      return BASE + "/storage/v1/object/public/" + BUCKET + "/" + caminho;
    },

    // ---- contas ----
    async entrar(email, senha) {
      const d = await bruto("/auth/v1/token?grant_type=password", { method: "POST", auth: false, json: { email: String(email).trim(), password: senha } });
      guarda(normaliza(d));
    },
    async sair() {
      try { if (sessao) await bruto("/auth/v1/logout?scope=local", { method: "POST" }); } catch (e) { /* ok */ }
      guarda(null);
    },
    esqueci: (email, voltarPara) => bruto("/auth/v1/recover", { method: "POST", auth: false, json: { email: String(email).trim(), redirect_to: voltarPara } }),
    // usa o token que veio no link do e-mail de recuperação
    async definirSenhaComToken(token, nova) {
      await bruto("/auth/v1/user", { method: "PUT", auth: false, token, json: { password: nova } });
    },
    async trocarSenha(atual, nova) {
      const email = Supa.email();
      await bruto("/auth/v1/token?grant_type=password", { method: "POST", auth: false, json: { email, password: atual } })
        .catch((e) => { throw new ErroApi(e.status === 400 ? "A senha atual está incorreta." : e.message, e.status); });
      await req("/auth/v1/user", { method: "PUT", json: { password: nova } });
    },
    // usado quando a sessão é criada a partir do link de recuperação
    iniciarSessaoDeToken(accessToken, refreshToken) {
      let email = "";
      try { email = JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch (e) { /* ok */ }
      guarda({ access_token: accessToken, refresh_token: refreshToken, expires_at: Math.floor(Date.now() / 1000) + 3000, email: email.toLowerCase() });
    },
  };
  window.Supa = Supa;
})();
