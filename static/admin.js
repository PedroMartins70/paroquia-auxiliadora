(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const TIPOS_EVENTO = [["solenidade", "Solenidade"], ["festa", "Festa"], ["memoria", "Memória"], ["paroquia", "Nossa paróquia"]];

  // ---------- helpers ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  const safeImg = (u) => {
    u = u || "";
    if (/^\/?static\/img\/[\w.-]+$/.test(u)) return u.replace(/^\//, "");
    return /^https:\/\/[\w.-]+\.supabase\.co\/storage\/v1\/object\/public\/fotos\/[\w.-]+$/.test(u) ? u : null;
  };
  let toastTimer;
  function toast(msg, err) {
    const t = $("#toast");
    t.textContent = msg; t.className = "show" + (err ? " err" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ""), 3500);
  }


  // Campos numéricos (os formulários entregam texto)
  const INTS = new Set(["ordem", "ano", "dia", "mes", "festa_id"]);
  const TABELAS = ["padres", "pastorais", "galeria", "galeria_eventos", "avisos", "festas", "festa_fotos", "horarios", "eventos"];
  const limpa = (body) => {
    const o = {};
    for (const [k, v] of Object.entries(body || {})) {
      if (k === "id") continue;
      if (INTS.has(k)) { const n = parseInt(v, 10); o[k] = Number.isFinite(n) ? n : (k === "ordem" ? 0 : null); }
      else o[k] = typeof v === "string" ? v.trim() : v;
    }
    return o;
  };
  let specCache = null;
  function validaSettings(vals) {
    if (!specCache) {
      specCache = {};
      SETTING_GROUPS.forEach(([, fields]) => fields.forEach((f) => { specCache[f.n] = f; }));
    }
    const out = {};
    for (const [k, v0] of Object.entries(vals)) {
      if (k.startsWith("_")) continue;
      let v = String(v0 == null ? "" : v0).trim();
      const f = specCache[k];
      if (f) {
        const rot = f.l.replace(/\s*\(.*$/, "");
        if (f.max && f.t !== "image" && v.length > f.max) throw new Error(`${rot}: máximo de ${f.max} caracteres.`);
        if (f.t === "url" && v && !/^https?:\/\/[^\s"'<>]+$/.test(v)) throw new Error(`${rot}: informe um link completo, começando com https://`);
        if (k === "whatsapp" && v) { v = v.replace(/\D/g, ""); if (v.length < 10 || v.length > 15) throw new Error("WhatsApp: use só números, com 55 + DDD (10 a 15 dígitos)."); }
        if ((k === "lat" || k === "lng") && v) { const n = Number(v.replace(",", ".")); if (!Number.isFinite(n) || Math.abs(n) > 180) throw new Error(`${rot}: número inválido.`); v = String(n); }
      }
      out[k] = v;
    }
    return out;
  }

  // Tradução das chamadas da tela para o Supabase
  async function api(method, path, body) {
    try {
      const [res, id] = path.split("/");
      if (res === "me") {
        if (!Supa.logado()) throw new Error("sem sessão");
        return { email: Supa.email() };
      }
      if (res === "settings") {
        if (method === "GET") {
          const rows = await Supa.select("settings", "select=key,value");
          return Object.fromEntries(rows.filter((r) => !r.key.startsWith("_")).map((r) => [r.key, r.value]));
        }
        const vals = validaSettings(body);
        await Supa.upsert("settings", Object.entries(vals).map(([key, value]) => ({ key, value })), "key");
        return { ok: true };
      }
      if (res === "admins") {
        if (method === "GET") return (await Supa.select("admins", "select=email&order=email")).map((a) => ({ id: a.email, email: a.email }));
        if (method === "POST") {
          const email = String(body.email || "").trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
          await Supa.insert("admins", { email }); return { ok: true };
        }
        if (method === "DELETE") {
          const email = decodeURIComponent(id);
          if (email === Supa.email()) throw new Error("Você não pode remover o seu próprio acesso.");
          await Supa.remove("admins", "email=eq." + encodeURIComponent(email)); return { ok: true };
        }
      }
      if (res === "senha") {
        const nova = String(body.nova || "");
        if (nova.length < 10) throw new Error("A nova senha precisa ter pelo menos 10 caracteres.");
        await Supa.trocarSenha(String(body.atual || ""), nova); return { ok: true };
      }
      if (TABELAS.includes(res)) {
        if (method === "GET") return Supa.select(res, "select=*&order=id");
        if (method === "POST") return Supa.insert(res, limpa(body));
        if (method === "PUT") {
          const r = await Supa.update(res, "id=eq." + encodeURIComponent(id), limpa(body));
          if (!r || !r.length) throw new Error("Não foi possível salvar (registro não encontrado ou sem permissão).");
          return r[0];
        }
        if (method === "DELETE") { await Supa.remove(res, "id=eq." + encodeURIComponent(id)); return { ok: true }; }
      }
      throw new Error("Operação desconhecida.");
    } catch (e) {
      if (e.status === 401) { showLogin("Sua sessão expirou. Entre novamente."); throw new Error("Sessão expirada."); }
      throw e;
    }
  }

  // Reduz fotos grandes antes do envio (celulares geram arquivos de vários MB)
  async function prepareImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900_000) return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const tipo = file.type === "image/png" ? "image/png" : "image/jpeg";
      const blob = await new Promise((r) => c.toBlob(r, tipo, 0.86));
      return blob && blob.size < file.size ? blob : file;
    } catch (e) { return file; }
  }
  async function uploadImage(file) {
    const blob = await prepareImage(file);
    try { return await Supa.enviarFoto(blob, file.name); }
    catch (e) { if (e.status === 401) { showLogin("Sua sessão expirou. Entre novamente."); } throw e; }
  }

  // ---------- olho para mostrar/esconder senha ----------
  function addEye(input) {
    if (!input || input.dataset.eye) return;
    input.dataset.eye = "1";
    const NS = "http://www.w3.org/2000/svg";
    const icon = (open) => {
      const s = document.createElementNS(NS, "svg");
      s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
      s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
      const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); s.append(e); };
      add("path", { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" });
      add("circle", { cx: "12", cy: "12", r: "3" });
      if (!open) add("path", { d: "M3 3l18 18" });
      return s;
    };
    const wrap = document.createElement("div"); wrap.className = "pw-wrap";
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "pw-eye"; btn.setAttribute("aria-label", "Mostrar senha"); btn.title = "Mostrar senha";
    btn.append(icon(true));
    btn.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-label", show ? "Esconder senha" : "Mostrar senha"); btn.title = btn.getAttribute("aria-label");
      btn.replaceChildren(icon(!show));
      input.focus();
    });
    input.parentNode.insertBefore(wrap, input);
    wrap.append(input, btn);
  }
  document.querySelectorAll("input[type=password]").forEach(addEye);

  // ---------- login ----------
  function showLogin(msg) {
    $("#app").hidden = true; $("#login").hidden = false;
    mostra("form-login");
    setMsg(msg || "");
  }
  function setMsg(text, ok) { const m = $("#login-msg"); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }
  const mostra = (id) => { ["form-login", "form-esqueci", "form-reset"].forEach((x) => { $("#" + x).hidden = x !== id; }); setMsg(""); };

  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    btn.disabled = true; setMsg("");
    try { await Supa.entrar(f.email.value, f.senha.value); f.senha.value = ""; boot(); }
    catch (err) { setMsg(err.message); } finally { btn.disabled = false; }
  });
  // esqueci minha senha: o Supabase envia um link; ao clicar, volta para esta página já com permissão de trocar a senha
  $("#go-esqueci").addEventListener("click", () => { $("#form-esqueci").email.value = $("#form-login").email.value; mostra("form-esqueci"); });
  $("#esqueci-back").addEventListener("click", () => mostra("form-login"));
  $("#form-esqueci").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    btn.disabled = true; setMsg("");
    try {
      await Supa.esqueci(f.email.value, location.origin + location.pathname);
      mostra("form-login"); setMsg("Se o e-mail estiver cadastrado, enviamos um link para criar a nova senha. Confira também o spam.", true);
    } catch (err) { setMsg(err.message); } finally { btn.disabled = false; }
  });
  let tokenRecuperacao = null;
  $("#form-reset").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    if (f.nova.value !== f.nova2.value) return setMsg("As senhas não conferem.");
    if (f.nova.value.length < 10) return setMsg("A senha precisa ter pelo menos 10 caracteres.");
    btn.disabled = true; setMsg("");
    try {
      await Supa.definirSenhaComToken(tokenRecuperacao, f.nova.value);
      f.reset(); tokenRecuperacao = null; mostra("form-login");
      setMsg("Senha alterada! Entre com a nova senha.", true);
    } catch (err) { setMsg(/expir|invalid|jwt/i.test(err.message) ? "O link expirou. Peça um novo em “Esqueci minha senha”." : err.message); } finally { btn.disabled = false; }
  });
  $("#logout").addEventListener("click", async () => { await Supa.sair(); showLogin(); });

  // ---------- formulários genéricos ----------
  function imageField(f, value) {
    let current = value || "";
    const preview = h("div", { class: "slot" });
    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif" });
    const remove = h("button", { type: "button", class: "btn small", text: "Remover" });
    const draw = () => {
      clear(preview);
      const src = safeImg(current);
      preview.append(src ? h("img", { src, alt: "Pré-visualização" }) : h("div", { class: "ph", text: "sem imagem" }));
      remove.hidden = !current;
    };
    file.addEventListener("change", async () => {
      if (!file.files[0]) return;
      try { toast("Enviando imagem…"); current = await uploadImage(file.files[0]); draw(); toast("Imagem enviada."); }
      catch (err) { toast(err.message, true); }
      file.value = "";
    });
    remove.addEventListener("click", () => { current = ""; draw(); });
    draw();
    return { el: h("div", { class: "imgfield" }, preview, h("div", {}, file, h("div", { style: "margin-top:.4rem" }, remove))), get: () => current };
  }

  function buildForm(fields, values) {
    const getters = {};
    const nodes = fields.map((f) => {
      const v = values && values[f.n] != null ? values[f.n] : f.def != null ? f.def : "";
      let input;
      if (f.t === "image") {
        const im = imageField(f, v); getters[f.n] = im.get; input = im.el;
      } else if (f.t === "textarea") {
        input = h("textarea", { name: f.n, class: f.tall ? "tall" : null, maxlength: f.max || null }); input.value = v; getters[f.n] = () => input.value;
      } else if (f.t === "select") {
        input = h("select", { name: f.n }, f.opts.map(([val, lab]) => h("option", { value: val, text: lab })));
        input.value = String(v); getters[f.n] = () => input.value;
      } else {
        input = h("input", { type: f.t === "number" ? "number" : f.t === "url" ? "url" : f.t === "date" ? "date" : "text", name: f.n, min: f.min, max: f.max, step: f.step, placeholder: f.ph || null, maxlength: f.t === "text" || f.t === "url" ? f.max || 300 : null });
        input.value = v; getters[f.n] = () => input.value;
      }
      if (f.req) input.required = true;
      return h("label", { class: f.t === "image" ? "" : null }, f.l, f.hint ? h("small", { text: f.hint }) : null, input);
    });
    return { nodes, collect: () => Object.fromEntries(Object.entries(getters).map(([k, g]) => [k, g()])) };
  }

  const dlg = $("#dlg");
  function openDialog(title, bodyNodes) {
    clear(dlg).append(h("h3", { text: title }), ...bodyNodes);
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  // ---------- lista de registros (padres, pastorais, etc.) ----------
  function listView(cfg) {
    const list = h("div", { class: "list" });
    const root = h("div", {},
      h("div", { class: "bar" }, h("h2", { text: cfg.title }), h("button", { type: "button", class: "btn primary", onclick: () => edit(null), text: "+ Adicionar" })),
      cfg.help ? h("p", { class: "help", text: cfg.help }) : null, list);
    let rows = [];

    async function load() {
      try {
        rows = (await api("GET", cfg.key)).filter(cfg.filter || (() => true)).sort(cfg.sort || ((a, b) => a.id - b.id));
        clear(list);
        if (!rows.length) list.append(h("div", { class: "empty", text: "Nada cadastrado ainda." }));
        rows.forEach((r) => {
          const img = cfg.thumb && safeImg(r[cfg.thumb]);
          list.append(h("div", { class: "row" },
            cfg.thumb ? (img ? h("img", { class: "thumb", src: img, alt: "" }) : h("div", { class: "thumb", text: "sem foto" })) : null,
            h("div", { class: "txt" }, h("strong", { text: cfg.title1(r) }), cfg.title2 ? h("small", { text: cfg.title2(r) }) : null),
            h("div", { class: "acts" },
              h("button", { type: "button", class: "btn small", onclick: () => edit(r), text: "Editar" }),
              h("button", { type: "button", class: "btn small danger", onclick: () => del(r), text: "Excluir" }))));
        });
      } catch (e) { toast(e.message, true); }
    }

    async function del(r) {
      if (!confirm(`Excluir "${cfg.title1(r)}"? Isso não pode ser desfeito.`)) return;
      try { await api("DELETE", `${cfg.key}/${r.id}`); toast("Excluído."); load(); } catch (e) { toast(e.message, true); }
    }

    function edit(r) {
      const form = buildForm(cfg.fields, r || cfg.defaults || {});
      const submit = h("button", { type: "submit", class: "btn primary", text: "Salvar" });
      const f = h("form", {}, ...form.nodes);
      const extra = r && cfg.extra ? cfg.extra(r) : null;
      f.append(h("div", { class: "dlg-actions" }, h("button", { type: "button", class: "btn", onclick: () => dlg.close(), text: "Fechar" }), submit));
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); submit.disabled = true;
        try {
          const data = Object.assign({}, cfg.fixed || {}, form.collect());
          if (r) { await api("PUT", `${cfg.key}/${r.id}`, data); toast("Alterações salvas."); dlg.close(); }
          else {
            const created = await api("POST", cfg.key, data); toast("Adicionado.");
            if (cfg.extra) { dlg.close(); await load(); const fresh = rows.find((x) => x.id === created.id); if (fresh) return edit(fresh); }
            dlg.close();
          }
          load();
        } catch (err) { toast(err.message, true); } finally { submit.disabled = false; }
      });
      openDialog(r ? "Editar" : "Adicionar", [f, extra]);
    }

    load();
    return root;
  }

  // ---------- definições de cada seção ----------
  const ordem = { n: "ordem", l: "Ordem de exibição", t: "number", def: 0, min: 0, max: 9999, hint: "Números menores aparecem primeiro." };
  const byOrdem = (a, b) => a.ordem - b.ordem || a.id - b.id;

  function backupView() {
    const msg = h("p", { class: "help" });
    const go = h("button", { type: "button", class: "btn primary", text: "Baixar cópia dos dados agora" });
    go.addEventListener("click", async () => {
      go.disabled = true; msg.textContent = "";
      try {
        const dump = { gerado_em: new Date().toISOString() };
        for (const t of ["settings", ...TABELAS]) dump[t] = await Supa.select(t, "select=*&order=" + (t === "settings" ? "key" : "id"));
        const blob = new Blob([JSON.stringify(dump, null, 1)], { type: "application/json" });
        const a = h("a", { href: URL.createObjectURL(blob), download: "paroquia-dados-" + new Date().toISOString().slice(0, 10) + ".json" });
        document.body.append(a); a.click(); a.remove();
        toast("Cópia baixada.");
      } catch (err) { toast(err.message, true); } finally { go.disabled = false; }
    });
    return h("div", {},
      h("h2", { text: "Cópia de segurança" }),
      h("p", { class: "help", text: "Baixa um arquivo com todos os textos e cadastros do site (padres, pastorais, avisos, horários, festas…). As fotos ficam guardadas no Supabase e não vão nesse arquivo. Além disso, uma cópia automática é gerada toda semana no GitHub (veja o LEIA-ME)." }),
      h("fieldset", {}, h("legend", { text: "Baixar cópia" }), go, msg));
  }

  const VIEWS = {
    backup: backupView,
    avisos: () => listView({
      key: "avisos", title: "Mural da semana", help: "Recados e avisos que aparecem no site. Se você preencher “Mostrar até”, o aviso some sozinho depois dessa data. A ordem segue o número (menor primeiro).",
      title1: (r) => r.titulo, title2: (r) => (r.ate ? "Até " + r.ate.split("-").reverse().join("/") : "Sem data final") + " · Ordem " + r.ordem, sort: byOrdem,
      fields: [
        { n: "titulo", l: "Título do aviso", t: "text", req: 1, max: 140 },
        { n: "texto", l: "Texto (opcional)", t: "textarea", max: 800 },
        { n: "ate", l: "Mostrar até (opcional)", t: "date" }, ordem],
    }),
    padres: () => listView({
      key: "padres", title: "Padres", help: "Aparecem no carrossel “Nossos padres”.",
      thumb: "foto", title1: (r) => r.nome, title2: (r) => r.cargo, sort: byOrdem,
      fields: [
        { n: "nome", l: "Nome", t: "text", req: 1, max: 120, ph: "Pe. Nome Sobrenome" },
        { n: "cargo", l: "Cargo", t: "text", max: 80, ph: "Pároco, Vigário paroquial…" },
        { n: "foto", l: "Foto", t: "image" },
        { n: "bio", l: "Breve apresentação (opcional)", t: "textarea", max: 800 }, ordem],
    }),
    pastorais: () => listView({
      key: "pastorais", title: "Pastorais e movimentos", help: "Aparecem no carrossel e na lista “Mostrar todas”. Sem logo, o site mostra as iniciais.",
      thumb: "logo", title1: (r) => r.nome, title2: (r) => r.descricao.slice(0, 80), sort: byOrdem,
      fields: [
        { n: "nome", l: "Nome da pastoral", t: "text", req: 1, max: 120 },
        { n: "logo", l: "Logo", t: "image" },
        { n: "descricao", l: "O que ela faz (texto curto)", t: "textarea", max: 600 }, ordem],
    }),
    missas: () => listView({
      key: "horarios", title: "Horários de missa", help: "Use o formato 19:30 para o site calcular a “próxima missa”.",
      filter: (r) => r.tipo === "missa", fixed: { tipo: "missa" }, defaults: { dia: 0 },
      sort: (a, b) => a.dia - b.dia || a.hora.localeCompare(b.hora, "pt", { numeric: true }),
      title1: (r) => `${DIAS[r.dia]} · ${r.hora}`, title2: (r) => r.obs,
      fields: [
        { n: "dia", l: "Dia da semana", t: "select", opts: DIAS.map((d, i) => [i, d]) },
        { n: "hora", l: "Horário", t: "text", req: 1, max: 40, ph: "19:30" },
        { n: "obs", l: "Observação (opcional)", t: "text", max: 120, ph: "ex.: Missa com crianças" }],
    }),
    confissoes: () => listView({
      key: "horarios", title: "Horários de confissão", help: "Escreva como quiser, por exemplo “14h às 18h”.",
      filter: (r) => r.tipo === "confissao", fixed: { tipo: "confissao" }, defaults: { dia: 2 },
      sort: (a, b) => a.dia - b.dia || a.id - b.id,
      title1: (r) => `${DIAS[r.dia]} · ${r.hora}`, title2: (r) => r.obs,
      fields: [
        { n: "dia", l: "Dia da semana", t: "select", opts: DIAS.map((d, i) => [i, d]) },
        { n: "hora", l: "Horário", t: "text", req: 1, max: 40, ph: "14h às 18h" },
        { n: "obs", l: "Observação (opcional)", t: "text", max: 120 }],
    }),
    festas: () => listView({
      key: "festas", title: "Festas", help: "Cada festa pertence a um ano. Depois de salvar, você pode adicionar as fotos.",
      sort: (a, b) => b.ano - a.ano || a.ordem - b.ordem, title1: (r) => `${r.ano} · ${r.titulo}`, title2: (r) => r.periodo,
      defaults: { ano: new Date().getFullYear() },
      fields: [
        { n: "ano", l: "Ano", t: "number", req: 1, min: 1990, max: 2100 },
        { n: "titulo", l: "Título", t: "text", req: 1, max: 160, ph: "Festa da Padroeira" },
        { n: "periodo", l: "Período / datas", t: "text", max: 200, ph: "15 a 24 de maio" },
        { n: "descricao", l: "Descrição", t: "textarea", max: 2000, tall: 1 }, ordem],
      extra: photosManager,
    }),
    eventos: () => listView({
      key: "eventos", title: "Datas importantes", help: "Datas fixas que se repetem todo ano no calendário (ex.: 12/10 – Nossa Senhora Aparecida). Páscoa, Pentecostes e as outras datas móveis são calculadas automaticamente.",
      defaults: { mes: new Date().getMonth() + 1, dia: 1, tipo: "memoria" },
      sort: (a, b) => a.mes - b.mes || a.dia - b.dia,
      title1: (r) => `${String(r.dia).padStart(2, "0")}/${String(r.mes).padStart(2, "0")} · ${r.titulo}`,
      title2: (r) => (TIPOS_EVENTO.find((t) => t[0] === r.tipo) || [])[1],
      fields: [
        { n: "mes", l: "Mês", t: "select", opts: MESES.map((m, i) => [i + 1, m[0].toUpperCase() + m.slice(1)]) },
        { n: "dia", l: "Dia", t: "number", req: 1, min: 1, max: 31 },
        { n: "titulo", l: "Título", t: "text", req: 1, max: 160 },
        { n: "tipo", l: "Tipo", t: "select", opts: TIPOS_EVENTO },
        { n: "descricao", l: "Descrição (opcional)", t: "textarea", max: 400 }],
    }),
    paroquia: settingsView,
    galeria: galeriaView,
    galeria_eventos: () => galeriaGenerica("galeria_eventos"),
    admins: adminsView,
  };

  // fotos de uma festa
  function photosManager(festa) {
    const grid = h("div", { class: "photos" });
    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", multiple: true });
    const box = h("fieldset", {}, h("legend", { text: "Fotos da festa" }), h("p", { class: "help", text: "Envie várias fotos de uma vez. Cada alteração aqui é salva na hora." }), file, grid);
    async function load() {
      const all = await api("GET", "festa_fotos");
      clear(grid);
      all.filter((p) => p.festa_id === festa.id).sort(byOrdem).forEach((p) => {
        const cap = h("input", { type: "text", value: p.legenda, placeholder: "Legenda", maxlength: 160, "aria-label": "Legenda da foto" });
        cap.addEventListener("change", async () => { try { await api("PUT", `festa_fotos/${p.id}`, { legenda: cap.value }); toast("Legenda salva."); } catch (e) { toast(e.message, true); } });
        grid.append(h("div", { class: "photo" }, h("img", { src: safeImg(p.arquivo) || "", alt: p.legenda || "Foto" }), cap,
          h("button", { type: "button", class: "btn small danger", text: "Excluir", onclick: async () => { if (!confirm("Excluir esta foto?")) return; try { await api("DELETE", `festa_fotos/${p.id}`); load(); } catch (e) { toast(e.message, true); } } })));
      });
      if (!grid.children.length) grid.append(h("div", { class: "empty", text: "Nenhuma foto ainda." }));
    }
    file.addEventListener("change", async () => {
      const files = Array.from(file.files); if (!files.length) return;
      toast(`Enviando ${files.length} foto(s)…`);
      try {
        for (const f of files) { const url = await uploadImage(f); await api("POST", "festa_fotos", { festa_id: festa.id, arquivo: url, legenda: "" }); }
        toast("Fotos adicionadas.");
      } catch (e) { toast(e.message, true); }
      file.value = ""; load();
    });
    load();
    return box;
  }

  // configurações gerais
  const SETTING_GROUPS = [
    ["Identificação", [
      { n: "nome", l: "Nome da paróquia", t: "text", max: 140 },
      { n: "frase_hero", l: "Frase de boas-vindas", t: "text", max: 240 }]],
    ["Imagens", [
      { n: "foto_hero", l: "Foto principal (topo do site)", t: "image" },
      { n: "foto_sobre", l: "Foto da seção “Sobre”", t: "image" },
      { n: "imagem_padroeira", l: "Imagem da padroeira (seção Arquidiocese)", t: "image" }]],
    ["Sobre a paróquia", [
      { n: "sobre", l: "História", t: "textarea", tall: 1, max: 6000, hint: "Separe os parágrafos com uma linha em branco." },
      { n: "vicariato", l: "Vicariato e setor", t: "text", max: 120 },
      { n: "capelas", l: "Comunidades / capelas", t: "text", max: 300 }]],
    ["Avisos de missas e festas", [
      { n: "missas_extra", l: "Aviso na caixa “Santa Missa” (ex.: missa em outra comunidade)", t: "text", max: 300, hint: "Deixe em branco para esconder. A missa mensal do Santo Expedito também aparece sozinha no calendário." },
      { n: "festas_aviso", l: "Aviso na seção “Nossas festas”", t: "text", max: 300, hint: "Deixe em branco para esconder." }]],
    ["Liturgia diária (leituras do dia)", [
      { n: "leituras_url", l: "Link da página com as leituras do dia", t: "url", max: 400, hint: "O botão da seção “Liturgia diária” abre este link. Deixe em branco para esconder a seção." }]],
    ["Dízimo e PIX", [
      { n: "dizimo_titulo", l: "Título da seção", t: "text", max: 140 },
      { n: "dizimo_texto", l: "Texto de apresentação", t: "textarea", max: 600 },
      { n: "pix_chave", l: "Chave PIX", t: "text", max: 140, hint: "CNPJ, e-mail, telefone ou chave aleatória. Deixe em branco (e sem QR Code) para esconder a seção." },
      { n: "pix_favorecido", l: "Nome do favorecido", t: "text", max: 140 },
      { n: "pix_qr", l: "QR Code do PIX (imagem, opcional)", t: "image" }]],
    ["YouTube", [
      { n: "youtube", l: "Link do canal no YouTube", t: "url", max: 300, hint: "Aparece junto das outras redes e na seção do YouTube no fim do site. Deixe em branco para esconder." },
      { n: "youtube_titulo", l: "Título da seção do YouTube", t: "text", max: 140 },
      { n: "youtube_texto", l: "Texto da seção do YouTube", t: "textarea", max: 400 },
      { n: "youtube_video", l: "Vídeo em destaque (link de um vídeo, opcional)", t: "url", max: 300, hint: "Se preencher, o vídeo aparece na seção e toca ali mesmo. Ex.: https://www.youtube.com/watch?v=..." }]],
    ["Endereço e mapa", [
      { n: "endereco", l: "Endereço", t: "text", max: 240 },
      { n: "maps_url", l: "Link do Google Maps", t: "url", max: 400, hint: "Cole o link de “Compartilhar” do Google Maps. O endereço e o mapa abrem este link." },
      { n: "lat", l: "Latitude", t: "text", max: 20, hint: "Posição do marcador no mapa. Ex.: -16.016383" },
      { n: "lng", l: "Longitude", t: "text", max: 20, hint: "Ex.: -48.077131" }]],
    ["Secretaria e redes sociais", [
      { n: "secretaria_fone", l: "Telefone da secretaria (como será exibido)", t: "text", max: 40 },
      { n: "secretaria_horario", l: "Horário de atendimento", t: "text", max: 200 },
      { n: "secretaria_texto", l: "Texto de apresentação", t: "textarea", max: 600 },
      { n: "whatsapp", l: "WhatsApp da secretaria (só números, com 55 + DDD)", t: "text", max: 20, ph: "5561999999999", hint: "Deixe em branco para esconder o botão." },
      { n: "whatsapp_msg", l: "Mensagem inicial do WhatsApp", t: "text", max: 200 },
      { n: "instagram", l: "Link do Instagram", t: "url", max: 300 },
      { n: "facebook", l: "Link do Facebook", t: "url", max: 300 }]],
    ["Arquidiocese", [
      { n: "arq_url", l: "Link da página da paróquia no site da Arquidiocese", t: "url", max: 400 },
      { n: "arq_texto", l: "Texto de convite", t: "textarea", max: 800 }]],
  ];
  function settingsView() {
    const root = h("div", {}, h("h2", { text: "Dados da paróquia" }), h("p", { class: "help", text: "Textos, endereço, telefone, redes sociais e imagens do site." }));
    api("GET", "settings").then((vals) => {
      const forms = SETTING_GROUPS.map(([title, fields]) => ({ title, ...buildForm(fields, vals) }));
      const f = h("form", {});
      forms.forEach((g) => f.append(h("fieldset", {}, h("legend", { text: g.title }), ...g.nodes)));
      const save = h("button", { type: "submit", class: "btn primary", text: "Salvar alterações" });
      f.append(h("div", { class: "sticky-save" }, save));
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); save.disabled = true;
        try { await api("PUT", "settings", Object.assign({}, ...forms.map((g) => g.collect()))); toast("Dados salvos."); }
        catch (err) { toast(err.message, true); } finally { save.disabled = false; }
      });
      root.append(f);
    }).catch((e) => toast(e.message, true));
    return root;
  }

  // galeria de fotos (carrossel abaixo da seção "Sobre")
  function galeriaView() { return galeriaGenerica("galeria"); }
  function galeriaGenerica(recurso) {
    const ev = recurso === "galeria_eventos";
    const root = h("div", {},
      h("h2", { text: ev ? "Galeria dos eventos" : "Galeria de fotos" }),
      h("p", { class: "help", text: ev
        ? "Fotos dos eventos da paróquia (casamentos comunitários, batismos, crismas, primeira eucaristia, MAC, EJC, ECC…). Cada foto pode ter um título (aparece acima) e uma descrição (aparece abaixo). Formato retrato 1000×1300 funciona melhor. Fica logo abaixo das pastorais e some enquanto não houver fotos."
        : "Fotos de atividades e eventos da paróquia. Aparecem em um carrossel logo abaixo da história. Enquanto não houver nenhuma foto, a seção fica escondida no site." }));

    // título e legenda da seção
    const box = h("fieldset", {}, h("legend", { text: "Título e legenda da seção" }));
    api("GET", "settings").then((vals) => {
      const form = buildForm(ev ? [
        { n: "atividades_titulo", l: "Título da seção", t: "text", max: 140 },
        { n: "atividades_texto", l: "Legenda (texto abaixo do título, opcional)", t: "textarea", max: 400 }] : [
        { n: "galeria_titulo", l: "Título da seção", t: "text", max: 140 },
        { n: "galeria_texto", l: "Legenda (texto abaixo do título, opcional)", t: "textarea", max: 400 }], vals);
      const save = h("button", { type: "submit", class: "btn primary", text: "Salvar título e legenda" });
      const f = h("form", {}, ...form.nodes, h("div", { class: "dlg-actions" }, save));
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); save.disabled = true;
        try { await api("PUT", "settings", form.collect()); toast("Título e legenda salvos."); }
        catch (err) { toast(err.message, true); } finally { save.disabled = false; }
      });
      box.append(f);
    }).catch((e) => toast(e.message, true));

    // envio de várias fotos de uma vez
    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", multiple: true });
    const bulk = h("fieldset", {}, h("legend", { text: "Adicionar várias fotos de uma vez" }),
      h("p", { class: "help", text: "Escolha uma ou mais fotos. Depois, clique em Editar em cada uma para escrever o título e a descrição (opcional)." }), file);

    const makeList = () => listView({
      key: recurso, title: "Fotos da galeria", help: "Use Editar para trocar a foto ou escrever a descrição. A ordem de exibição segue o número (menor aparece primeiro).",
      thumb: "foto", title1: (r) => (ev ? r.titulo : "") || r.descricao || "Sem descrição", title2: (r) => "Ordem " + r.ordem, sort: byOrdem,
      fields: ev ? [
        { n: "foto", l: "Foto", t: "image" },
        { n: "titulo", l: "Título (aparece acima da foto)", t: "text", max: 120 },
        { n: "descricao", l: "Descrição (aparece abaixo da foto)", t: "textarea", max: 600 }, ordem] : [
        { n: "foto", l: "Foto", t: "image" },
        { n: "descricao", l: "Descrição (opcional)", t: "textarea", max: 300 }, ordem],
    });
    let list = makeList();

    file.addEventListener("change", async () => {
      const files = Array.from(file.files); if (!files.length) return;
      toast(`Enviando ${files.length} foto(s)…`);
      try {
        for (const f of files) { const url = await uploadImage(f); await api("POST", recurso, { foto: url, descricao: "", ordem: 0 }); }
        toast("Fotos adicionadas.");
      } catch (e) { toast(e.message, true); }
      file.value = "";
      const nova = makeList(); list.replaceWith(nova); list = nova;
    });

    root.append(box, bulk, list);
    return root;
  }

  // administradores e senha
  function adminsView() {
    const root = h("div", {}, h("h2", { text: "Administradores" }),
      h("p", { class: "help", text: "Quem está nesta lista pode editar o site. Cada pessoa entra com o próprio e-mail e senha." }));
    const list = h("div", { class: "list" });
    async function load() {
      const rows = await api("GET", "admins"); clear(list);
      rows.forEach((a) => list.append(h("div", { class: "row" }, h("div", { class: "txt" }, h("strong", { text: a.email }), a.email === Supa.email() ? h("small", { text: "Você" }) : null),
        h("div", { class: "acts" }, a.email === Supa.email() ? null : h("button", { type: "button", class: "btn small danger", text: "Remover", onclick: async () => {
          if (!confirm(`Remover o acesso de ${a.email}?`)) return;
          try { await api("DELETE", "admins/" + encodeURIComponent(a.id)); toast("Removido."); load(); } catch (e) { toast(e.message, true); } } })))));
    }
    const add = buildForm([{ n: "email", l: "E-mail do novo administrador", t: "text", req: 1, max: 200 }], {});
    const addBtn = h("button", { type: "submit", class: "btn primary", text: "Adicionar à lista" });
    const addForm = h("form", {}, h("fieldset", {}, h("legend", { text: "Novo administrador" }),
      h("p", { class: "help", text: "Dois passos: (1) adicione o e-mail aqui; (2) no painel do Supabase, em Authentication › Users › Add user, crie o login dessa pessoa com o mesmo e-mail e uma senha (marque “Auto Confirm User”). O passo a passo está no LEIA-ME." }),
      ...add.nodes, h("div", { class: "dlg-actions" }, addBtn)));
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("POST", "admins", add.collect()); toast("Adicionado à lista."); addForm.reset(); load(); } catch (err) { toast(err.message, true); }
    });
    const pw = buildForm([
      { n: "atual", l: "Senha atual", t: "text", req: 1, max: 200 },
      { n: "nova", l: "Nova senha (mínimo 10 caracteres)", t: "text", req: 1, max: 200 }], {});
    pw.nodes.forEach((n) => { const i = n.querySelector("input"); i.type = "password"; i.autocomplete = "new-password"; addEye(i); });
    const pwForm = h("form", {}, h("fieldset", {}, h("legend", { text: "Trocar minha senha" }), ...pw.nodes,
      h("div", { class: "dlg-actions" }, h("button", { type: "submit", class: "btn primary", text: "Trocar senha" }))));
    pwForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("PUT", "senha", pw.collect()); toast("Senha alterada."); pwForm.reset(); } catch (err) { toast(err.message, true); }
    });
    root.append(list, addForm, pwForm);
    load().catch((e) => toast(e.message, true));
    return root;
  }

  // ---------- navegação ----------
  const MENU = [
    ["paroquia", "Dados da paróquia"], ["avisos", "Mural da semana"], ["galeria", "Galeria de fotos"], ["padres", "Padres"], ["missas", "Horários de missa"],
    ["confissoes", "Horários de confissão"], ["pastorais", "Pastorais"], ["galeria_eventos", "Galeria dos eventos"], ["festas", "Festas"],
    ["eventos", "Datas importantes"], ["admins", "Administradores"], ["backup", "Backup"],
  ];
  function show(key) {
    Array.from($("#side").children).forEach((b) => b.setAttribute("aria-current", b.dataset.k === key ? "page" : "false"));
    clear($("#content")).append(VIEWS[key]());
    history.replaceState(null, '', '#' + key);
  }
  async function boot() {
    try {
      const me = await api("GET", "me");
      // só administradores conseguem ler a lista; quem não está nela é barrado aqui
      const lista = await api("GET", "admins");
      if (!lista.length) { await Supa.sair(); return showLogin("Este e-mail não tem permissão de administrador deste site."); }
      $("#who").textContent = me.email;
    } catch (e) { if ($("#login").hidden) showLogin(); return; }
    $("#login").hidden = true; $("#app").hidden = false;
    const side = clear($("#side"));
    MENU.forEach(([k, l]) => side.append(h("button", { type: "button", "data-k": k, text: l, onclick: () => show(k) })));
    const start = location.hash.slice(1);
    show(VIEWS[start] ? start : "paroquia");
  }

  // Chegou pelo link do e-mail "esqueci minha senha"? (o Supabase manda o token na parte # do endereço)
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("access_token") && hash.get("type") === "recovery") {
    tokenRecuperacao = hash.get("access_token");
    history.replaceState(null, "", location.pathname);
    $("#app").hidden = true; $("#login").hidden = false; mostra("form-reset");
  } else if (hash.get("error_code") || hash.get("error_description")) {
    history.replaceState(null, "", location.pathname);
    showLogin("O link do e-mail expirou ou já foi usado. Peça um novo em “Esqueci minha senha”.");
  } else {
    boot();
  }
})();
