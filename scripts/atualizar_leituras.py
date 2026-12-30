#!/usr/bin/env python3
"""Busca as leituras do dia (Canção Nova) e grava no Supabase. Também mantém o projeto "acordado".

Roda sozinho todo dia pelo GitHub Actions (.github/workflows/diario.yml).
Usa só a biblioteca padrão do Python. Variáveis de ambiente:
  SUPABASE_URL          https://xxxx.supabase.co
  SUPABASE_SERVICE_KEY  chave secreta (service_role / secret) — nunca coloque no código!
"""
import json, os, re, sys, time
from datetime import datetime, timezone, timedelta
from html import unescape
from html.parser import HTMLParser
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

LEITURAS_URL = "https://liturgia.cancaonova.com/pb/"
MESES = {"jan": 1, "fev": 2, "mar": 3, "abr": 4, "mai": 5, "jun": 6, "jul": 7, "ago": 8, "set": 9, "out": 10, "nov": 11, "dez": 12}


class _ParagrafosParser(HTMLParser):
    """Converte o HTML de uma leitura em parágrafos de trechos (texto, negrito, nº de versículo)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.paras, self.cur, self.in_p, self.bold = [], [], False, 0

    def handle_starttag(self, tag, attrs):
        if tag == "p":
            self.in_p, self.cur, self.bold = True, [], 0
        elif tag in ("strong", "b") and self.in_p:
            self.bold += 1
        elif tag == "br" and self.in_p:
            self.cur.append(["\n", self.bold > 0])

    def handle_endtag(self, tag):
        if tag in ("strong", "b") and self.bold:
            self.bold -= 1
        elif tag == "p" and self.in_p:
            self.in_p = False
            self.paras.append(self.cur)

    def handle_data(self, data):
        if self.in_p:
            self.cur.append([data, self.bold > 0])


def _limpa_paragrafo(trechos):
    out = []
    for texto, negrito in trechos:
        texto = texto.replace("\xa0", " ")
        if not texto.strip() and not out:
            continue
        if negrito and re.fullmatch(r"\s*\d{1,3}[a-z]?\s*", texto):
            out.append({"t": texto.strip(), "v": True})
        elif out and not out[-1].get("v") and bool(out[-1].get("b")) == negrito:
            out[-1]["t"] += texto
        else:
            out.append({"t": texto, "b": True} if negrito else {"t": texto})
    if out:
        out[0]["t"] = re.sub(r"^\s*[-—–]\s*", "", out[0]["t"])
        out[-1]["t"] = out[-1]["t"].rstrip()
    plain = "".join(x["t"] for x in out).strip()
    return out, plain


def parse_leituras(html):
    """Extrai as leituras do HTML da página. Levanta ValueError se a estrutura não for reconhecida."""
    titulo = re.search(r'<h1 class="entry-title">\s*(.*?)\s*</h1>', html, re.S)
    cor = re.search(r'<span class="cor-liturgica">\s*Cor Lit[^:]*:\s*(.*?)\s*</span>', html, re.S)
    dia = re.search(r"<span class='dia'>(\d+)</span>\s*<span class='mes'>(.*?)</span>\s*<span class='ano'>(\d+)</span>", html, re.S)
    abas = re.findall(r'<a id="lit-(\d+)"[^>]*href="#liturgia-\1">\s*<label class="liturgia tipo-titulo">(.*?)</label>\s*<div class="referencia">(.*?)</div>', html, re.S)
    if not abas:
        raise ValueError("abas das leituras não encontradas")
    panes = {}
    for m in re.finditer(r'<div id="liturgia-(\d+)" class="tab-pane[^"]*">(.*?)(?=<div id="liturgia-\d+" class="tab-pane|<p style="font-style: italic|</article>)', html, re.S):
        panes[m.group(1)] = m.group(2)
    leituras = []
    for num, nome, ref in abas:
        corpo = panes.get(num)
        if corpo is None:
            continue
        corpo = re.sub(r'<div class="embeds-audio">.*?</div>', "", corpo, flags=re.S)
        corpo = re.sub(r"<(script|style|iframe)\b.*?</\1>", "", corpo, flags=re.S | re.I)
        p = _ParagrafosParser(); p.feed(corpo)
        blocos = []
        for trechos in p.paras:
            segs, plain = _limpa_paragrafo(trechos)
            if not plain:
                continue
            if re.match(r"^(Primeira Leitura|Segunda Leitura|Evangelho|Salmo|Respons[óo]rio)\b", plain) and len(plain) < 120:
                continue
            blocos.append(segs)
        if blocos:
            leituras.append({"tipo": unescape(re.sub(r"<.*?>", "", nome)).strip(),
                             "ref": unescape(re.sub(r"<.*?>", "", ref)).strip(), "blocos": blocos})
    if not leituras:
        raise ValueError("nenhuma leitura encontrada")
    return {
        "titulo": unescape(titulo.group(1)).strip() if titulo else "",
        "cor": unescape(cor.group(1)).strip() if cor else "",
        "data": f"{dia.group(1)} {dia.group(2)} {dia.group(3)}" if dia else "",
        "leituras": leituras,
        "fonte": LEITURAS_URL,
    }


def buscar_leituras():
    req = Request(LEITURAS_URL, headers={"User-Agent": "Mozilla/5.0 (site da paroquia)", "Accept-Language": "pt-BR"})
    with urlopen(req, timeout=20) as r:
        html = r.read(3_000_000).decode("utf-8", "replace")
    return parse_leituras(html)


def hoje_brasilia():
    """Data de hoje em Brasília (UTC-3), no formato AAAA-MM-DD."""
    return (datetime.now(timezone.utc) - timedelta(hours=3)).strftime("%Y-%m-%d")


def data_iso(texto):
    """'25 Nov 2026' (ou '25 Dez. 2026') -> '2026-11-25'. Se não reconhecer, usa a data de hoje em Brasília,
    porque a página da Canção Nova sempre mostra a liturgia do dia."""
    m = re.search(r"(\d{1,2})\D+?([A-Za-zçÇ]{3})\w*\D+?(\d{4})", texto or "")
    if m and m.group(2).lower() in MESES:
        return f"{int(m.group(3)):04d}-{MESES[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"
    print(f"Aviso: data da página não reconhecida ({texto!r}); usando a data de hoje.")
    return hoje_brasilia()


def supa(path, metodo="GET", corpo=None, extra=None):
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not key:
        sys.exit("Faltam os segredos SUPABASE_URL e SUPABASE_SERVICE_KEY (veja o LEIA-ME).")
    h = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):  # chave antiga (JWT) também vai em Authorization
        h["Authorization"] = "Bearer " + key
    h.update(extra or {})
    data = json.dumps(corpo).encode() if corpo is not None else None
    with urlopen(Request(url + path, data=data, method=metodo, headers=h), timeout=30) as r:
        return r.read()


def main():
    # 1) mantém o projeto ativo (qualquer consulta ao banco já conta como atividade)
    supa("/rest/v1/settings?select=key&limit=1")
    print("Supabase respondeu: projeto ativo.")

    # 2) leituras do dia
    ultimo = None
    for tentativa in range(1, 4):
        try:
            dados = buscar_leituras()
            break
        except (URLError, HTTPError, ValueError, TimeoutError, OSError) as e:
            ultimo = e
            print(f"Tentativa {tentativa} falhou: {e!r}")
            time.sleep(8 * tentativa)
    else:
        print("Não foi possível obter as leituras agora; o site mostrará o botão para a Canção Nova.")
        return  # não derruba a rotina: o passo de manter ativo já foi cumprido
    dados["data"] = data_iso(dados.get("data", ""))
    supa("/rest/v1/leituras?on_conflict=id", "POST",
         [{"id": 1, "dados": dados, "atualizado": datetime.now(timezone.utc).isoformat()}],
         {"Prefer": "resolution=merge-duplicates,return=minimal"})
    print("Leituras gravadas:", dados["data"], "-", dados.get("titulo", ""))


if __name__ == "__main__":
    main()
