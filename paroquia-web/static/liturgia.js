/* Cálculos do calendário litúrgico (rito romano, adaptado ao Brasil). */
(function () {
  const D = (y, m, d) => new Date(y, m, d, 12);
  const add = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };
  const key = (dt) => dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate();

  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return D(y, month - 1, day);
  }

  // 1º domingo do Advento: 4º domingo antes do Natal
  function advent1(y) {
    const xmas = D(y, 11, 25);
    return add(xmas, -(xmas.getDay() || 7) - 21);
  }

  // No Brasil a Epifania é celebrada no domingo entre 2 e 8 de janeiro
  function epiphany(y) {
    for (let d = 2; d <= 8; d++) { const x = D(y, 0, d); if (x.getDay() === 0) return x; }
  }
  // Batismo do Senhor: domingo seguinte (ou segunda-feira se a Epifania cair em 7 ou 8)
  function baptism(y) {
    const e = epiphany(y);
    return e.getDate() >= 7 ? add(e, 1) : add(e, 7);
  }
  function holyFamily(y) {
    for (let d = 26; d <= 31; d++) { const x = D(y, 11, d); if (x.getDay() === 0) return x; }
    return D(y, 11, 30);
  }

  const CORES = {
    roxo: { nome: "roxo", hex: "#6b3fa0" },
    branco: { nome: "branco", hex: "#d9c98f" },
    verde: { nome: "verde", hex: "#3f7d4e" },
    vermelho: { nome: "vermelho", hex: "#a3262f" },
  };

  /** Ano litúrgico que começa no Advento do ano civil Y. */
  function litYear(Y) {
    const a1 = advent1(Y), a2 = advent1(Y + 1), E = easter(Y + 1);
    const bap = baptism(Y + 1), ash = add(E, -46), pent = add(E, 49);
    const seasons = [
      { id: "advento", nome: "Advento", ini: a1, fim: D(Y, 11, 24), cor: "roxo",
        desc: "Tempo de espera e preparação para o Natal." },
      { id: "natal", nome: "Tempo do Natal", ini: D(Y, 11, 25), fim: bap, cor: "branco",
        desc: "Celebramos o nascimento de Jesus, a Epifania e o Batismo do Senhor." },
      { id: "comum1", nome: "Tempo Comum (1ª parte)", ini: add(bap, 1), fim: add(ash, -1), cor: "verde",
        desc: "Acompanhamos a vida pública de Jesus, seus ensinamentos e milagres." },
      { id: "quaresma", nome: "Quaresma", ini: ash, fim: add(E, -4), cor: "roxo",
        desc: "Quarenta dias de oração, jejum e esmola, a caminho da Páscoa." },
      { id: "triduo", nome: "Tríduo Pascal", ini: add(E, -3), fim: add(E, -1), cor: "vermelho",
        desc: "Quinta-feira Santa, Sexta-feira da Paixão e Sábado Santo: o coração do ano litúrgico." },
      { id: "pascal", nome: "Tempo Pascal", ini: E, fim: pent, cor: "branco",
        desc: "Cinquenta dias de alegria pela Ressurreição, até Pentecostes." },
      { id: "comum2", nome: "Tempo Comum (2ª parte)", ini: add(pent, 1), fim: add(a2, -1), cor: "verde",
        desc: "Retomamos o caminho com Jesus até a Solenidade de Cristo Rei." },
    ];
    return {
      ano: Y,
      ini: a1,
      fim: add(a2, -1),
      cicloDomingos: ["A", "B", "C"][Y % 3],        // Advento 2025 → A, 2026 → B, 2027 → C
      cicloSemana: (Y + 1) % 2 === 1 ? "I" : "II",   // ano civil ímpar → I
      seasons,
    };
  }

  function seasonOf(date) {
    const y = date.getFullYear();
    const Y = key(date) >= key(advent1(y)) ? y : y - 1;
    const ly = litYear(Y);
    const k = key(date);
    return ly.seasons.find((s) => k >= key(s.ini) && k <= key(s.fim)) || null;
  }

  /** Datas móveis do ano civil y. */
  function movable(y) {
    const E = easter(y), a1 = advent1(y);
    const m = (data, titulo, desc) => ({ data, titulo, tipo: "movel", descricao: desc });
    return [
      m(holyFamily(y), "Sagrada Família: Jesus, Maria e José", "Festa celebrada no domingo dentro da oitava do Natal."),
      m(epiphany(y), "Epifania do Senhor", "Manifestação de Jesus a todos os povos (Reis Magos)."),
      m(baptism(y), "Batismo do Senhor", "Encerra o Tempo do Natal."),
      m(add(E, -46), "Quarta-feira de Cinzas", "Início da Quaresma. Dia de jejum e abstinência."),
      m(add(E, -7), "Domingo de Ramos", "Início da Semana Santa: entrada de Jesus em Jerusalém."),
      m(add(E, -3), "Quinta-feira Santa", "Missa da Ceia do Senhor e lava-pés. Início do Tríduo Pascal."),
      m(add(E, -2), "Sexta-feira da Paixão", "Paixão e morte do Senhor. Dia de jejum e abstinência."),
      m(add(E, -1), "Sábado Santo — Vigília Pascal", "A noite santa da Ressurreição."),
      m(E, "Páscoa da Ressurreição", "A maior festa dos cristãos: Cristo ressuscitou!"),
      m(add(E, 7), "Domingo da Divina Misericórdia", "Segundo domingo da Páscoa."),
      m(add(E, 42), "Ascensão do Senhor", "No Brasil, celebrada no 7º domingo da Páscoa."),
      m(add(E, 49), "Pentecostes", "Vinda do Espírito Santo. Nascimento da Igreja."),
      m(add(E, 56), "Santíssima Trindade", "Solenidade em honra a Deus Pai, Filho e Espírito Santo."),
      m(add(E, 60), "Corpus Christi", "Solenidade do Corpo e Sangue de Cristo. Procissão eucarística."),
      m(add(E, 68), "Sagrado Coração de Jesus", "Solenidade, na sexta-feira após o Corpus Christi."),
      m(add(a1, -7), "Nosso Senhor Jesus Cristo, Rei do Universo", "Último domingo do ano litúrgico."),
      m(a1, "1º Domingo do Advento", "Início do novo ano litúrgico."),
      m(add(a1, 7), "2º Domingo do Advento", ""),
      m(add(a1, 14), "3º Domingo do Advento", "Domingo da alegria (Gaudete)."),
      m(add(a1, 21), "4º Domingo do Advento", ""),
    ];
  }

  window.Liturgia = { easter, advent1, litYear, seasonOf, movable, CORES, key, add, D };
})();
