(function () {
  "use strict";
  const L2 = window.Liturgia;
  const $ = (s, r = document) => r.querySelector(s);
  const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const TIPOS = {
    solenidade: "Solenidade", festa: "Festa", memoria: "Memória",
    paroquia: "Nossa paróquia", movel: "Data móvel",
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  const safeUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(u || "") ? u : null);
  const safeImg = (u) => {
    u = u || "";
    if (/^\/?static\/img\/[\w.-]+$/.test(u)) return u.replace(/^\//, "");
    return /^https:\/\/[\w.-]+\.supabase\.co\/storage\/v1\/object\/public\/fotos\/[\w.-]+$/.test(u) ? u : null;
  };
  const pad = (n) => String(n).padStart(2, "0");
  const fmtDate = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const longDate = (d) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  function fmtHora(t) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
    if (!m) return t;
    return +m[2] === 0 ? `${+m[1]}h` : `${+m[1]}h${m[2]}`;
  }
  function paragraphs(text) {
    return String(text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => h("p", { text: p }));
  }
  const icon = (name) => {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "22"); s.setAttribute("height", "22");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.9");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    const add = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); s.appendChild(e); };
    if (name === "instagram") {
      add("rect", { x: 3, y: 3, width: 18, height: 18, rx: 5 });
      add("circle", { cx: 12, cy: 12, r: 4 });
      add("circle", { cx: 17.3, cy: 6.7, r: 0.6 });
    } else if (name === "facebook") {
      add("path", { d: "M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5A.5.5 0 0 1 14 8z" });
    } else if (name === "youtube") {
      add("path", { d: "M22 8.2a2.8 2.8 0 0 0-2-2C18.3 5.8 12 5.8 12 5.8s-6.300 0-8 .4a2.8 2.8 0 0 0-2 2C1.600 9.800 1.600 12 1.600 12s0 2.200.4 3.800a2.800 2.800 0 0 0 2 2c1.700.4 8 .4 8 .4s6.300 0 8-.4a2.800 2.800 0 0 0 2-2c.4-1.600.4-3.800.4-3.800s0-2.200-.4-3.800z" });
      add("path", { d: "M10 15V9l5 3-5 3z" });
    } else if (name === "whatsapp") {
      add("path", { d: "M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" });
      add("path", { d: "M9 8.5c0 3.5 3 6.5 6.5 6.5l1.2-1.3-2-1-1 .7a4 4 0 0 1-2.1-2.1l.7-1-1-2L9 8.5z" });
    }
    return s;
  };

  // ---------- carrossel ----------
  function initCarousel(root, { autoplay = false, dots = null } = {}) {
    const track = $(".car-track", root);
    const prev = $(".car-btn.prev", root), next = $(".car-btn.next", root);
    const items = () => Array.from(track.children);
    const step = () => {
      const first = items()[0];
      if (!first) return track.clientWidth;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const perPage = Math.max(1, Math.round((track.clientWidth + gap) / (first.getBoundingClientRect().width + gap)));
      return (first.getBoundingClientRect().width + gap) * perPage;
    };
    const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    const go = (dir) => {
      if (dir > 0 && atEnd()) track.scrollTo({ left: 0, behavior: reduceMotion ? "auto" : "smooth" });
      else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth, behavior: reduceMotion ? "auto" : "smooth" });
      else track.scrollBy({ left: dir * step(), behavior: reduceMotion ? "auto" : "smooth" });
    };
    prev.addEventListener("click", () => go(-1));
    next.addEventListener("click", () => go(1));
    root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    });
    root.tabIndex = 0;

    const sync = () => {
      const n = items().length;
      const hide = track.scrollWidth <= track.clientWidth + 4;
      prev.hidden = next.hidden = hide;
      if (dots) {
        const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        Array.from(dots.children).forEach((d, k) => d.setAttribute("aria-current", k === i ? "true" : "false"));
      }
      return n;
    };
    let t; track.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(sync, 60); }, { passive: true });
    window.addEventListener("resize", sync);
    if (dots) {
      clear(dots);
      items().forEach((_, i) => dots.append(h("button", {
        type: "button", "aria-label": `Ir para o item ${i + 1}`,
        onclick: () => track.scrollTo({ left: i * track.clientWidth, behavior: reduceMotion ? "auto" : "smooth" }),
      })));
    }
    sync();

    if (autoplay && !reduceMotion && items().length > 1) {
      let timer = null, paused = false;
      const start = () => { stop(); timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, 6500); };
      const stop = () => { if (timer) clearInterval(timer); timer = null; };
      ["mouseenter", "focusin", "touchstart"].forEach((ev) => root.addEventListener(ev, () => (paused = true), { passive: true }));
      ["mouseleave", "focusout"].forEach((ev) => root.addEventListener(ev, () => (paused = false)));
      start();
    }
  }

  // ---------- seções ----------
  function renderHeader(S) {
    document.title = `${S.nome} — Gama, DF`;
    $("#hero-nome").textContent = S.nome;
    $("#hero-end").textContent = S.endereco;
    const fone = $("#hero-fone"), digits = (S.secretaria_fone || "").replace(/\D/g, "");
    $("#hero-fone-text").textContent = S.secretaria_fone;
    if (digits.length >= 8) fone.href = "tel:" + (digits.length <= 11 ? "+55" : "+") + digits; else fone.hidden = true;
    $("#hero-frase").textContent = S.frase_hero;
    $("#foot-nome").textContent = S.nome;
    $("#foot-end").textContent = S.endereco;
    const hero = safeImg(S.foto_hero);
    if (hero) $("#hero-bg").style.setProperty("--hero", `url("${new URL(hero, document.baseURI).href}")`);
  }

  function renderSobre(S) {
    const box = clear($("#sobre-texto"));
    paragraphs(S.sobre).forEach((p) => box.append(p));
    const img = $("#foto-sobre"), src = safeImg(S.foto_sobre);
    if (src) img.src = src; else img.closest("figure").hidden = true;
    const facts = clear($("#facts"));
    [["Fundação", "2001"], ["Localização", S.vicariato], ["Comunidades", S.capelas]]
      .filter(([, v]) => v)
      .forEach(([k, v]) => facts.append(h("li", {}, h("span", { text: k }), h("strong", { text: v }))));
  }

  const silhouette = () => {
    const wrap = h("div", { class: "priest-ph", role: "img", "aria-label": "Foto em breve" });
    wrap.append(h("span", { class: "cross", text: "✝" }), h("small", { text: "Foto em breve" }));
    return wrap;
  };

  function renderPadres(padres) {
    const track = clear($("#padres-track"));
    padres.forEach((p) => {
      const photo = safeImg(p.foto);
      track.append(h("article", { class: "priest-slide" },
        h("div", { class: "priest-photo" }, photo ? h("img", { src: photo, alt: `Foto de ${p.nome}`, loading: "lazy" }) : silhouette()),
        h("div", { class: "priest-info" },
          h("p", { class: "role", text: p.cargo }),
          h("h3", { text: p.nome }),
          p.bio ? h("p", { class: "bio", text: p.bio }) : null)));
    });
    if (!padres.length) $("#padres").hidden = true;
    initCarousel($("#car-padres"), { autoplay: true, dots: $("#padres-dots") });
  }

  function renderHorarios(S, horarios) {
    for (const tipo of ["missa", "confissao"]) {
      const dl = clear($("#times-" + tipo));
      const byDay = {};
      horarios.filter((x) => x.tipo === tipo).forEach((x) => (byDay[x.dia] = byDay[x.dia] || []).push(x));
      const days = Object.keys(byDay).map(Number).sort((a, b) => a - b);
      if (!days.length) dl.append(h("p", { class: "times-note", text: "Horários em breve." }));
      days.forEach((d) => {
        const chips = byDay[d].map((x) => h("span", { class: "chip", title: x.obs || null }, fmtHora(x.hora), x.obs ? h("em", { text: ` · ${x.obs}` }) : null));
        dl.append(h("div", { class: "row" }, h("dt", { text: DIAS[d] }), h("dd", {}, chips)));
      });
    }
    const ex = $("#missas-extra");
    ex.textContent = S.missas_extra || ""; ex.hidden = !S.missas_extra;
    $("#times-secretaria").textContent = `${S.secretaria_horario}. Telefone: ${S.secretaria_fone}.`;
    // Próxima missa
    const now = new Date();
    let best = null;
    horarios.filter((x) => x.tipo === "missa" && /^\d{1,2}:\d{2}$/.test(x.hora)).forEach((x) => {
      const [hh, mm] = x.hora.split(":").map(Number);
      for (let off = 0; off < 8; off++) {
        const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off, hh, mm);
        if (dt.getDay() === x.dia && dt > now) { if (!best || dt < best.dt) best = { dt, x }; break; }
      }
    });
    if (best) {
      const diff = Math.round((new Date(best.dt.getFullYear(), best.dt.getMonth(), best.dt.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
      const when = diff === 0 ? "hoje" : diff === 1 ? "amanhã" : DIAS[best.dt.getDay()].toLowerCase();
      const when2 = when.charAt(0).toUpperCase() + when.slice(1);
      $("#next-mass-text").textContent = `${when2}, às ${fmtHora(best.x.hora)}`;
      $("#next-mass").hidden = false;
    }
  }

  // ----- calendário litúrgico -----
  const cal = { litY: null, y: null, m: null, sel: null, eventos: [] };

  // Datas da paróquia que se repetem por regra (não por dia fixo)
  function paroquiais(y) {
    const out = [];
    const ev = (data, titulo, descricao) => out.push({ data, titulo, tipo: "paroquia", descricao });
    // 3ª segunda-feira de cada mês: missa na Comunidade Santo Expedito
    for (let m = 0; m < 12; m++) {
      const first = new Date(y, m, 1, 12);
      const dia = 1 + ((8 - first.getDay()) % 7) + 14;
      ev(new Date(y, m, dia, 12), "Missa na Comunidade Santo Expedito", "Toda 3ª segunda-feira do mês, às 19h30.");
    }
    // Festas da paróquia: 2º fim de semana de maio (sábado e domingo); novena nos 9 dias anteriores
    const m1 = new Date(y, 4, 1, 12);
    const sab = 1 + ((6 - m1.getDay() + 7) % 7) + 7;
    const sabado = new Date(y, 4, sab, 12);
    for (let i = 9; i >= 1; i--) ev(new Date(y, 4, sab - i, 12), `Novena da festa (${10 - i}º dia)`, "Novena preparatória para as festas da paróquia.");
    ev(sabado, "Início das festas da paróquia", "As festas começam no segundo fim de semana de maio.");
    ev(new Date(y, 4, sab + 1, 12), "Festas da paróquia", "Segundo fim de semana de maio.");
    return out;
  }

  function eventsOfYear(y) {
    const fixed = cal.eventos.map((e) => ({ data: new Date(y, e.mes - 1, e.dia, 12), titulo: e.titulo, tipo: e.tipo, descricao: e.descricao }));
    return fixed.concat(L2.movable(y), paroquiais(y));
  }

  function renderLitYear() {
    const ly = L2.litYear(cal.litY);
    $("#lit-title").textContent = `Ano litúrgico ${ly.ano}–${ly.ano + 1}`;
    $("#lit-sub").textContent = `Domingos: ano ${ly.cicloDomingos} · Dias de semana: ano ${ly.cicloSemana} · ${fmtDate(ly.ini)} a ${fmtDate(ly.fim)}`;
    const total = (ly.fim - ly.ini) / 864e5 + 1;
    const today = new Date();
    const bar = clear($("#season-bar"));
    const list = clear($("#season-list"));
    ly.seasons.forEach((s) => {
      const days = Math.round((s.fim - s.ini) / 864e5) + 1;
      const cor = L2.CORES[s.cor];
      const current = L2.key(today) >= L2.key(s.ini) && L2.key(today) <= L2.key(s.fim);
      const seg = h("div", { class: "seg" + (current ? " current" : ""), style: `flex:${days};background:${cor.hex}`, title: `${s.nome}: ${fmtDate(s.ini)} a ${fmtDate(s.fim)}` });
      if (days / total > 0.1) seg.append(h("span", { class: s.cor === "branco" ? "dark" : "", text: s.nome.replace(" (1ª parte)", "").replace(" (2ª parte)", "").replace("Tempo ", "") }));
      bar.append(seg);
      list.append(h("li", { class: current ? "current" : "" },
        h("span", { class: "swatch", style: `background:${cor.hex}` }),
        h("div", {},
          h("strong", { text: s.nome }), current ? h("span", { class: "badge", text: "estamos aqui" }) : null,
          h("small", { text: `${fmtDate(s.ini)} → ${fmtDate(s.fim)} · cor ${cor.nome}` }),
          h("p", { text: s.desc }))));
    });
  }

  function renderMonth() {
    const { y, m } = cal;
    $("#m-title").textContent = `${MESES[m][0].toUpperCase() + MESES[m].slice(1)} de ${y}`;
    const evs = eventsOfYear(y).filter((e) => e.data.getMonth() === m);
    const byDay = {};
    evs.forEach((e) => (byDay[e.data.getDate()] = byDay[e.data.getDate()] || []).push(e));
    const grid = clear($("#m-grid"));
    const first = new Date(y, m, 1, 12), n = new Date(y, m + 1, 0).getDate();
    for (let i = 0; i < first.getDay(); i++) grid.append(h("div", { class: "cell empty" }));
    const today = new Date();
    for (let d = 1; d <= n; d++) {
      const date = new Date(y, m, d, 12);
      const season = L2.seasonOf(date);
      const list = byDay[d] || [];
      const types = [...new Set(list.map((e) => e.tipo))].slice(0, 4);
      const isToday = L2.key(date) === L2.key(today);
      const COR = { solenidade: "#a87b2a", paroquia: "#8b3f4a", festa: "#a65f40", movel: "#6e5476", memoria: "#5f7a4a" };
      const ordem = Object.keys(COR).filter((t) => types.includes(t));
      let fundo = null;
      if (ordem.length === 1) fundo = COR[ordem[0]];
      else if (ordem.length > 1) {
        const p = 100 / ordem.length;
        fundo = "linear-gradient(135deg," + ordem.map((t, k) => `${COR[t]} ${k * p}% ${(k + 1) * p}%`).join(",") + ")";
      }
      const btn = h("button", {
        type: "button",
        style: fundo && cal.sel !== d ? `background:${fundo}` : null,
        class: "cell" + (isToday ? " today" : "") + (cal.sel === d ? " sel" : "") + (list.length ? " has" : "") + (fundo ? " colored" : "") + (date.getDay() === 0 ? " sun" : ""),
        "aria-label": `${d} de ${MESES[m]}${list.length ? ": " + list.map((e) => e.titulo).join("; ") : ""}`,
        "aria-pressed": cal.sel === d ? "true" : "false",
        onclick: () => { cal.sel = d; renderMonth(); },
      },
        h("span", { class: "num", text: d }),
        h("span", { class: "lit", style: season ? `background:${L2.CORES[season.cor].hex}` : null }));
      grid.append(btn);
    }
    // painel
    const panel = clear($("#day-panel"));
    if (cal.sel) {
      const date = new Date(y, m, cal.sel, 12);
      const season = L2.seasonOf(date);
      panel.append(h("h4", { text: `${DIAS[date.getDay()]}, ${longDate(date)}` }));
      if (season) panel.append(h("p", { class: "season-line" }, h("span", { class: "swatch", style: `background:${L2.CORES[season.cor].hex}` }), `${season.nome} · cor ${L2.CORES[season.cor].nome}`));
      const dayEvs = byDay[cal.sel] || [];
      if (!dayEvs.length) panel.append(h("p", { class: "muted", text: "Nenhuma data especial cadastrada neste dia." }));
      dayEvs.forEach((e) => panel.append(h("div", { class: "ev" },
        h("span", { class: "tag t-" + e.tipo, text: TIPOS[e.tipo] }),
        h("strong", { text: e.titulo }),
        e.descricao ? h("p", { text: e.descricao }) : null)));
    }
    panel.append(h("h5", { text: "Neste mês" }));
    const ul = h("ul", { class: "month-list" });
    evs.sort((a, b) => a.data - b.data).forEach((e) => ul.append(h("li", {},
      h("button", { type: "button", onclick: () => { cal.sel = e.data.getDate(); renderMonth(); } },
        h("span", { class: "d", text: pad(e.data.getDate()) }), h("i", { class: "t-" + e.tipo }), e.titulo))));
    if (!evs.length) ul.append(h("li", { class: "muted", text: "Sem datas cadastradas." }));
    panel.append(ul);
  }

  function setupCalendar(eventos) {
    cal.eventos = eventos;
    const now = new Date();
    cal.y = now.getFullYear(); cal.m = now.getMonth(); cal.sel = now.getDate();
    cal.litY = L2.key(now) >= L2.key(L2.advent1(now.getFullYear())) ? now.getFullYear() : now.getFullYear() - 1;
    $("#lit-prev").onclick = () => { cal.litY--; renderLitYear(); };
    $("#lit-next").onclick = () => { cal.litY++; renderLitYear(); };
    const shift = (d) => {
      cal.m += d;
      if (cal.m < 0) { cal.m = 11; cal.y--; } else if (cal.m > 11) { cal.m = 0; cal.y++; }
      const t = new Date();
      cal.sel = cal.y === t.getFullYear() && cal.m === t.getMonth() ? t.getDate() : null;
      renderMonth();
    };
    $("#m-prev").onclick = () => shift(-1);
    $("#m-next").onclick = () => shift(1);
    $("#m-today").onclick = () => { const t = new Date(); cal.y = t.getFullYear(); cal.m = t.getMonth(); cal.sel = t.getDate(); renderMonth(); };
    const lg = clear($("#m-legend"));
    Object.entries(TIPOS).forEach(([k, v]) => lg.append(h("li", {}, h("i", { class: "t-" + k }), v)));
    lg.append(h("li", { class: "lit-note", text: "A barra colorida em cada dia mostra a cor litúrgica." }));
    renderLitYear();
    renderMonth();
  }

  // ----- pastorais -----
  const STOP = new Set(["da", "de", "do", "dos", "das", "e", "pastoral", "ministério", "ministros", "movimento"]);
  function initials(name) {
    const w = name.split(/\s+/).filter((x) => !STOP.has(x.toLowerCase()));
    const base = w.length >= 2 && name.split(/\s+/).length > 3 ? w[0][0] + w[1][0] : (w[0] || name).slice(0, 2);
    return base.toUpperCase();
  }
  function hueOf(str) { let x = 0; for (const c of str) x = (x * 31 + c.charCodeAt(0)) % 360; return x; }
  function pastoralCard(p) {
    const logo = safeImg(p.logo);
    const badge = logo
      ? h("img", { src: logo, alt: `Logo da ${p.nome}`, loading: "lazy" })
      : h("span", { class: "initials", style: `--h:${hueOf(p.nome)}`, "aria-hidden": "true", text: initials(p.nome) });
    return h("article", { class: "pastoral" },
      h("div", { class: "logo" }, badge),
      h("h3", { text: p.nome }),
      h("p", { text: p.descricao || "" }));
  }
  function renderPastorais(pastorais) {
    const track = clear($("#pastorais-track"));
    pastorais.forEach((p) => track.append(pastoralCard(p)));
    const all = clear($("#pastorais-all"));
    pastorais.forEach((p) => all.append(pastoralCard(p)));
    initCarousel($("#car-pastorais"), { autoplay: true });
    const btn = $("#pastorais-toggle");
    if (!pastorais.length) { $("#pastorais").hidden = true; return; }
    btn.addEventListener("click", () => {
      const open = all.hidden;
      all.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Mostrar menos" : "Mostrar todas";
      if (open) all.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    });
  }

  // ----- galeria de fotos -----
  function renderGaleria(S, fotos) {
    const sec = $("#galeria");
    const items = (fotos || []).filter((f) => safeImg(f.foto));
    if (!items.length) { sec.hidden = true; return; }
    sec.hidden = false;
    $("#galeria-titulo").textContent = S.galeria_titulo || "Galeria";
    const lead = $("#galeria-texto");
    lead.textContent = S.galeria_texto || "";
    lead.hidden = !S.galeria_texto;
    const track = clear($("#galeria-track"));
    items.forEach((f) => {
      const src = safeImg(f.foto);
      track.append(h("figure", { class: "shot" },
        h("button", { type: "button", class: "shot-btn", "aria-label": "Ampliar foto" + (f.descricao ? ": " + f.descricao : ""), onclick: () => openPhoto(src, f.descricao) },
          h("img", { src, alt: f.descricao || "Foto de uma atividade da paróquia", loading: "lazy" })),
        f.descricao ? h("figcaption", { text: f.descricao }) : null));
    });
    initCarousel($("#car-galeria"), { autoplay: true });
  }

  function renderAtividades(S, fotos) {
    const sec = $("#atividades");
    const items = (fotos || []).filter((f) => safeImg(f.foto));
    if (!items.length) { sec.hidden = true; return; }
    sec.hidden = false;
    $("#atividades-titulo").textContent = S.atividades_titulo || "Eventos";
    const lead = $("#atividades-texto");
    lead.textContent = S.atividades_texto || ""; lead.hidden = !S.atividades_texto;
    const track = clear($("#eventos-track"));
    const anyTitle = items.some((f) => f.titulo);
    items.forEach((f) => {
      const src = safeImg(f.foto);
      const full = [f.titulo, f.descricao].filter(Boolean).join(" — ");
      track.append(h("figure", { class: "shot" },
        anyTitle ? h("figcaption", { class: "shot-title", text: f.titulo || "" }) : null,
        h("button", { type: "button", class: "shot-btn", "aria-label": "Ampliar foto" + (full ? ": " + full : ""), onclick: () => openPhoto(src, full) },
          h("img", { src, alt: full || "Foto de um evento da paróquia", loading: "lazy" })),
        f.descricao ? h("p", { class: "shot-desc", text: f.descricao }) : null));
    });
    initCarousel($("#car-eventos"), { autoplay: true });
  }

  function renderLeituras(S) {
    const url = safeUrl(S.leituras_url), sec = $("#leituras");
    if (!url) { sec.hidden = true; return; }
    sec.hidden = false;
    $("#leituras-link").href = url;
    const hoje = new Date(), d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12);
    $("#leituras-data").textContent = `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
    const season = L2.seasonOf(d);
    const hojeEv = eventsOfYear(d.getFullYear()).filter((e) => L2.key(e.data) === L2.key(d)).map((e) => e.titulo);
    const partes = [];
    if (season) partes.push(`${season.nome} · cor ${L2.CORES[season.cor].nome.toLowerCase()}`);
    hojeEv.slice(0, 2).forEach((t) => partes.push(t));
    $("#leituras-sub").textContent = partes.join(" · ");

    const panel = $("#leit-panel"), tabs = $("#leit-tabs");
    const falha = () => {
      tabs.hidden = true;
      clear(panel).append(
        h("p", { class: "leit-msg", text: "Não foi possível carregar as leituras agora." }),
        h("a", { class: "btn btn-light", href: url, target: "_blank", rel: "noopener noreferrer" }, "Ler no site da Canção Nova ", h("span", { class: "arr", "aria-hidden": "true", text: "↗" })));
    };
    const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    Supa.select("leituras", "select=dados&id=eq.1")
      .then((r) => {
        const dados = r && r[0] && r[0].dados;
        // só mostra se forem as leituras de hoje; senão cai no botão para a Canção Nova
        if (!dados || dados.data !== iso(hoje)) return Promise.reject("desatualizado");
        return dados;
      })
      .then((dados) => {
        const lista = (dados.leituras || []).filter((l) => l.blocos && l.blocos.length);
        if (!lista.length) return falha();
        if (dados.titulo) $("#leituras-sub").textContent = [dados.titulo, dados.cor ? "cor " + dados.cor.toLowerCase() : ""].filter(Boolean).join(" · ");
        clear(tabs); tabs.hidden = false;
        const show = (k) => {
          Array.from(tabs.children).forEach((b, n) => { b.setAttribute("aria-selected", n === k ? "true" : "false"); b.tabIndex = n === k ? 0 : -1; });
          const l = lista[k];
          clear(panel).append(
            h("h3", { class: "leit-ref", text: `${l.tipo} · ${l.ref}` }),
            ...l.blocos.map((segs) => h("p", { class: "leit-p" }, ...segs.map((s) =>
              s.v ? h("sup", { text: s.t }) : s.b ? h("strong", { text: s.t }) : document.createTextNode(s.t)))));
        };
        lista.forEach((l, k) => tabs.append(h("button", { type: "button", role: "tab", onclick: () => show(k) },
          h("span", { text: l.tipo }), h("small", { text: l.ref.length > 22 ? l.ref.slice(0, 20) + "…" : l.ref }))));
        show(0);
      })
      .catch(falha);
  }

  function renderMural(avisos) {
    const sec = $("#mural"), grid = clear($("#mural-grid"));
    if (!(avisos || []).length) { sec.hidden = true; return; }
    sec.hidden = false;
    avisos.forEach((a) => {
      let ate = null;
      if (a.ate && /^\d{4}-\d{2}-\d{2}$/.test(a.ate)) { const [y, m, d] = a.ate.split("-"); ate = `Válido até ${d}/${m}/${y}`; }
      grid.append(h("article", { class: "aviso" }, h("h3", { text: a.titulo }),
        a.texto ? h("p", { text: a.texto }) : null, ate ? h("span", { class: "ate", text: ate }) : null));
    });
  }

  function renderDizimo(S) {
    const sec = $("#dizimo"), chave = (S.pix_chave || "").trim(), qr = safeImg(S.pix_qr);
    if (!chave && !qr) { sec.hidden = true; return; }
    sec.hidden = false;
    $("#dizimo-titulo").textContent = S.dizimo_titulo || "Dízimo e ofertas";
    const t = $("#dizimo-texto"); t.textContent = S.dizimo_texto || ""; t.hidden = !S.dizimo_texto;
    const dados = $("#pix-dados"); dados.hidden = !chave;
    $("#pix-chave").textContent = chave;
    const fav = $("#pix-fav"); fav.textContent = S.pix_favorecido ? "Favorecido: " + S.pix_favorecido : ""; fav.hidden = !S.pix_favorecido;
    const box = $("#pix-qr-box"); box.hidden = !qr;
    if (qr) $("#pix-qr").src = qr;
    const btn = $("#pix-copiar");
    btn.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(chave); ok = true; } catch (e) {
        const ta = h("textarea", { readonly: "", style: "position:fixed;opacity:0" }); ta.value = chave; document.body.append(ta); ta.select();
        try { ok = document.execCommand("copy"); } catch (e2) { ok = false; } ta.remove();
      }
      btn.textContent = ok ? "Chave copiada!" : "Selecione e copie a chave";
      setTimeout(() => { btn.textContent = "Copiar chave"; }, 2500);
    };
  }

  function youtubeId(url) {
    const m = String(url || "").match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  function renderYoutube(S) {
    const sec = $("#youtube"), canal = safeUrl(S.youtube);
    if (!canal) { sec.hidden = true; return; }
    sec.hidden = false;
    $("#yt-titulo").textContent = S.youtube_titulo || "Acompanhe a paróquia no YouTube";
    const t = $("#yt-texto"); t.textContent = S.youtube_texto || ""; t.hidden = !S.youtube_texto;
    $("#yt-link").href = canal;
    const media = clear($("#yt-media")), id = youtubeId(S.youtube_video);
    if (!id) return;
    const frame = h("div", { class: "yt-frame" });
    const play = h("button", { type: "button", class: "yt-play", "aria-label": "Assistir ao vídeo" });
    const tri = document.createElementNS("http://www.w3.org/2000/svg", "svg"); tri.setAttribute("viewBox", "0 0 24 24");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", "M8 5v14l11-7z"); tri.append(p);
    play.append(h("span", {}, tri));
    play.onclick = () => {
      clear(frame).append(h("iframe", { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, title: "Vídeo da paróquia", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" }));
    };
    frame.append(h("img", { src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, alt: "", loading: "lazy" }), play);
    media.append(frame);
  }

  // ----- festas -----
  function openPhoto(src, caption) {
    let dlg = $("#lightbox");
    if (!dlg) {
      dlg = h("dialog", { id: "lightbox", "aria-label": "Foto ampliada" });
      document.body.append(dlg);
      dlg.addEventListener("click", () => dlg.close());
    }
    clear(dlg).append(
      h("img", { src, alt: caption || "Foto da festa" }),
      caption ? h("p", { text: caption }) : null,
      h("button", { type: "button", class: "lb-close", "aria-label": "Fechar", text: "✕" }));
    dlg.showModal();
  }
  function renderFestas(festas) {
    const tabs = clear($("#festas-tabs")), body = clear($("#festas-body"));
    if (!festas.length) { body.append(h("p", { class: "center lead light", text: "Em breve, fotos e histórias das nossas festas." })); return; }
    const years = [...new Set(festas.map((f) => f.ano))].sort((a, b) => b - a);
    const show = (year) => {
      Array.from(tabs.children).forEach((b) => b.setAttribute("aria-selected", String(+b.dataset.year === year)));
      clear(body);
      festas.filter((f) => f.ano === year).forEach((f) => {
        const photos = f.fotos.map((ph) => {
          const src = safeImg(ph.arquivo);
          if (!src) return null;
          return h("button", { type: "button", class: "ph", "aria-label": `Ampliar foto: ${ph.legenda || f.titulo}`, onclick: () => openPhoto(src, ph.legenda) },
            h("img", { src, alt: ph.legenda || `Foto da ${f.titulo}`, loading: "lazy" }));
        }).filter(Boolean);
        body.append(h("article", { class: "festa" },
          h("div", { class: "festa-text" },
            h("h3", { text: f.titulo }),
            f.periodo ? h("p", { class: "periodo", text: f.periodo }) : null,
            paragraphs(f.descricao)),
          photos.length ? h("div", { class: "gallery" }, photos) : h("p", { class: "muted light", text: "As fotos desta festa serão publicadas em breve." })));
      });
    };
    years.forEach((y) => tabs.append(h("button", { type: "button", role: "tab", "data-year": y, "aria-selected": "false", onclick: () => show(y), text: String(y) })));
    show(years[0]);
  }

  // ----- arquidiocese, localização, secretaria -----
  function renderArquidiocese(S) {
    $("#arq-texto").textContent = S.arq_texto;
    const img = safeImg(S.imagem_padroeira);
    if (img) $("#arq-img").src = img; else $("#arq-img").hidden = true;
    const a = $("#arq-link"), url = safeUrl(S.arq_url);
    if (url) a.href = url; else a.hidden = true;
    const f = clear($("#arq-facts"));
    [["Vicariato", S.vicariato], ["Comunidades", S.capelas]].filter(([, v]) => v).forEach(([k, v]) => f.append(h("li", {}, h("strong", { text: k + ": " }), v)));
  }

  function mapsUrl(S) {
    return safeUrl(S.maps_url) || (S.lat != null ? `https://www.google.com/maps/search/?api=1&query=${S.lat},${S.lng}` : null);
  }
  function renderLocalizacao(S) {
    const url = mapsUrl(S);
    $("#address-text").textContent = S.endereco;
    const card = $("#address-card");
    if (url) card.href = url;
    const box = $("#map");
    const open = () => url && window.open(url, "_blank", "noopener");
    if (typeof L === "undefined" || S.lat == null) {
      box.classList.add("map-fallback");
      box.append(h("p", { text: "Não foi possível carregar o mapa interativo." }), url ? h("a", { class: "btn btn-cocoa", href: url, target: "_blank", rel: "noopener noreferrer", text: "Abrir no Google Maps" }) : null);
      return;
    }
    const map = L.map(box, { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false }).setView([S.lat, S.lng], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(map);
    const pin = L.divIcon({ className: "pin-marker", html: "<span>✝</span>", iconSize: [40, 48], iconAnchor: [20, 46] });
    const marker = L.marker([S.lat, S.lng], { icon: pin, title: S.nome, keyboard: true, alt: "Localização da paróquia" }).addTo(map);
    marker.on("click", open);
    map.on("click", open);
    map.on("focus", () => map.scrollWheelZoom.enable());
    map.on("blur", () => map.scrollWheelZoom.disable());
  }

  function renderSecretaria(S) {
    $("#sec-texto").textContent = S.secretaria_texto;
    $("#sec-horario").textContent = S.secretaria_horario;
    const digits = (S.secretaria_fone || "").replace(/\D/g, "");
    const a = $("#sec-phone");
    a.textContent = S.secretaria_fone;
    if (digits.length >= 8) a.href = "tel:" + (digits.length <= 11 ? "+55" : "+") + digits;
    const soc = clear($("#social"));
    const wa = (S.whatsapp || "").replace(/\D/g, "");
    if (wa) soc.append(h("a", { class: "soc wa", href: `https://wa.me/${wa}?text=${encodeURIComponent(S.whatsapp_msg || "")}`, target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), h("span", {}, "WhatsApp", h("small", { text: "Secretaria" }))));
    const fb = safeUrl(S.facebook), ig = safeUrl(S.instagram), yt = safeUrl(S.youtube);
    if (fb) soc.append(h("a", { class: "soc fb", href: fb, target: "_blank", rel: "noopener noreferrer" }, icon("facebook"), h("span", {}, "Facebook", h("small", { text: "Siga a paróquia" }))));
    if (yt) soc.append(h("a", { class: "soc yt", href: yt, target: "_blank", rel: "noopener noreferrer" }, icon("youtube"), h("span", {}, "YouTube", h("small", { text: "Assista às celebrações" }))));
    if (ig) soc.append(h("a", { class: "soc ig", href: ig, target: "_blank", rel: "noopener noreferrer" }, icon("instagram"), h("span", {}, "Instagram", h("small", { text: "@auxiliadoradoscristaos" }))));
  }

  // ---------- navegação ----------
  function setupNav() {
    const btn = $("#menu-btn"), nav = $("#nav");
    const setOpen = (open) => {
      nav.classList.toggle("open", open);
      document.body.classList.toggle("nav-open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    };
    btn.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setOpen(false); btn.focus(); } });
    window.matchMedia("(min-width:1121px)").addEventListener("change", (m) => { if (m.matches) setOpen(false); });
    const bar = $("#topbar");
    const onScroll = () => bar.classList.toggle("scrolled", window.scrollY > 40);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    if ("IntersectionObserver" in window) {
      const links = Array.from(nav.querySelectorAll("a"));
      const io = new IntersectionObserver((es) => es.forEach((en) => {
        if (en.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
      }), { rootMargin: "-45% 0px -50% 0px" });
      document.querySelectorAll("main section[id]").forEach((s) => io.observe(s));
    }
  }

  // ---------- Google: link canônico e ficha da igreja (schema.org) ----------
  function seo(S) {
    const site = String((window.PAROQUIA_CONFIG || {}).SITE_URL || "").replace(/\/+$/, "");
    if (!site) return;
    const add = (tag, attrs) => { const el = document.createElement(tag); for (const k in attrs) el.setAttribute(k, attrs[k]); document.head.append(el); return el; };
    const foto = safeImg(S.foto_hero);
    const img = foto ? (/^https:/.test(foto) ? foto : site + "/" + foto) : "";
    add("link", { rel: "canonical", href: site + "/" });
    add("meta", { property: "og:url", content: site + "/" });
    if (img) add("meta", { property: "og:image", content: img });
    const ficha = { "@context": "https://schema.org", "@type": "CatholicChurch", name: S.nome || "", url: site + "/",
      telephone: S.secretaria_fone || "",
      address: { "@type": "PostalAddress", streetAddress: S.endereco || "", addressLocality: "Gama", addressRegion: "DF", addressCountry: "BR" },
      sameAs: [S.instagram, S.facebook, S.arq_url].filter(Boolean) };
    if (img) ficha.image = img;
    if (S.lat != null && S.lng != null) ficha.geo = { "@type": "GeoCoordinates", latitude: S.lat, longitude: S.lng };
    const sc = add("script", { type: "application/ld+json" }); sc.textContent = JSON.stringify(ficha);
  }

  // ---------- início ----------
  async function main() {
    const safe = (name, fn) => { try { fn(); } catch (e) { console.error("Falha em " + name + ":", e); } };
    safe("menu", setupNav);
    let data;
    try {
      data = await Supa.rpc("site_data");
      for (const k of ["lat", "lng"]) { const n = parseFloat(data.settings[k]); data.settings[k] = Number.isFinite(n) ? n : null; }
    } catch (e) {
      const f = $("#hero-frase"); if (f) f.textContent = Supa.configurado ? "Não foi possível carregar o conteúdo agora. Tente novamente em instantes." : "Site ainda sem configuração: preencha o arquivo config.js.";
      console.error(e);
      return;
    }
    const S = data.settings;
    safe("seo", () => seo(S));
    safe("topo", () => renderHeader(S));
    safe("sobre", () => renderSobre(S));
    safe("galeria", () => renderGaleria(S, data.galeria));
    safe("padres", () => renderPadres(data.padres));
    safe("horarios", () => renderHorarios(S, data.horarios));
    safe("mural", () => renderMural(data.avisos));
    safe("dizimo", () => renderDizimo(S));
    safe("youtube", () => renderYoutube(S));
    safe("calendario", () => setupCalendar(data.eventos));
    safe("leituras", () => renderLeituras(S));
    safe("pastorais", () => renderPastorais(data.pastorais));
    safe("atividades", () => renderAtividades(S, data.galeria_eventos));
    safe("festas-aviso", () => { const el = $("#festas-aviso"); el.textContent = S.festas_aviso || ""; el.hidden = !S.festas_aviso; });
    safe("festas", () => renderFestas(data.festas));
    safe("arquidiocese", () => renderArquidiocese(S));
    safe("localizacao", () => renderLocalizacao(S));
    safe("secretaria", () => renderSecretaria(S));
  }
  main();
})();
