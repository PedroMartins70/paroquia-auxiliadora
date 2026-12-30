#!/usr/bin/env python3
"""Leva os dados do site que rodava no seu computador (SQLite + fotos) para o Supabase.

Como usar (no Windows, dentro da pasta do projeto novo):
    py scripts\\migrar.py --banco "C:\\Users\\pedri\\Downloads\\paroquia\\data\\paroquia.db" --fotos "C:\\Users\\pedri\\Downloads\\paroquia\\data\\uploads"

O programa pergunta o endereço do Supabase e a chave SECRETA (a digitação da chave fica escondida).
Use --teste para só ver o que seria feito, sem enviar nada.
"""
import argparse, getpass, json, mimetypes, os, sqlite3, sys
from urllib.request import Request, urlopen
from urllib.error import HTTPError

IMG_SETTINGS = {"foto_hero", "foto_sobre", "imagem_padroeira", "pix_qr"}
# tabela: (colunas copiadas, coluna(s) de imagem)
TABELAS = {
    "padres": (["nome", "cargo", "foto", "bio", "ordem"], ["foto"]),
    "pastorais": (["nome", "descricao", "logo", "ordem"], ["logo"]),
    "galeria": (["foto", "descricao", "ordem"], ["foto"]),
    "galeria_eventos": (["foto", "titulo", "descricao", "ordem"], ["foto"]),
    "avisos": (["titulo", "texto", "ate", "ordem"], []),
    "horarios": (["tipo", "dia", "hora", "obs", "ordem"], []),
    "eventos": (["mes", "dia", "titulo", "tipo", "descricao"], []),
}


class Supa:
    def __init__(self, url, key, teste):
        self.url, self.key, self.teste = url.rstrip("/"), key.strip(), teste

    def _req(self, path, metodo="GET", corpo=None, headers=None, bruto=None):
        h = {"apikey": self.key}
        if self.key.startswith("eyJ"):
            h["Authorization"] = "Bearer " + self.key
        if corpo is not None:
            h["Content-Type"] = "application/json"
        h.update(headers or {})
        data = bruto if bruto is not None else (json.dumps(corpo).encode() if corpo is not None else None)
        try:
            with urlopen(Request(self.url + path, data=data, method=metodo, headers=h), timeout=120) as r:
                txt = r.read()
                return json.loads(txt) if txt else None
        except HTTPError as e:
            sys.exit(f"\nErro {e.code} do Supabase em {path}:\n{e.read().decode('utf-8', 'replace')[:400]}")

    def limpar(self, tabela):
        if not self.teste:
            self._req(f"/rest/v1/{tabela}?id=gt.0", "DELETE")

    def inserir(self, tabela, linhas):
        if self.teste or not linhas:
            return [{"id": i + 1} for i in range(len(linhas))]
        return self._req(f"/rest/v1/{tabela}", "POST", linhas, {"Prefer": "return=representation"})

    def upsert_settings(self, linhas):
        if not self.teste:
            self._req("/rest/v1/settings?on_conflict=key", "POST", linhas, {"Prefer": "resolution=merge-duplicates,return=minimal"})

    def enviar_foto(self, caminho_local, nome):
        tipo = mimetypes.guess_type(nome)[0] or "application/octet-stream"
        if not self.teste:
            with open(caminho_local, "rb") as f:
                self._req(f"/storage/v1/object/fotos/{nome}", "POST", headers={"Content-Type": tipo, "x-upsert": "true"}, bruto=f.read())
        return f"{self.url}/storage/v1/object/public/fotos/{nome}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--banco", default=os.path.join("data", "paroquia.db"), help="arquivo paroquia.db do site antigo")
    ap.add_argument("--fotos", default=os.path.join("data", "uploads"), help="pasta uploads do site antigo")
    ap.add_argument("--teste", action="store_true", help="não envia nada, só mostra o que faria")
    ap.add_argument("--sim", action="store_true", help="não pede confirmação")
    a = ap.parse_args()

    if not os.path.isfile(a.banco):
        sys.exit(f"Não achei o banco de dados: {a.banco}")
    url = os.environ.get("SUPABASE_URL") or (input("Endereço do Supabase (Project URL, https://xxxx.supabase.co): ").strip() if not a.teste else "https://exemplo.supabase.co")
    key = os.environ.get("SUPABASE_SERVICE_KEY") or (getpass.getpass("Chave SECRETA (service_role / secret) — não aparece ao digitar: ") if not a.teste else "teste")
    if not a.teste and not url.startswith(("https://", "http://127.0.0.1", "http://localhost")):
        sys.exit("O endereço precisa começar com https://")
    sb = Supa(url, key, a.teste)

    con = sqlite3.connect(a.banco)
    con.row_factory = sqlite3.Row
    existentes = {r[0] for r in con.execute("select name from sqlite_master where type='table'")}

    def linhas(tabela, ordem="id"):
        if tabela not in existentes:
            return []
        return [dict(r) for r in con.execute(f"select * from {tabela} order by {ordem}")]

    if not a.teste and not a.sim:
        print("\nATENÇÃO: isto APAGA o conteúdo atual do site no Supabase (padres, pastorais, fotos, avisos, horários,")
        print("datas e festas) e coloca no lugar o que está no banco do seu computador.")
        if input("Digite SIM para continuar: ").strip().upper() != "SIM":
            sys.exit("Cancelado.")

    enviadas, faltando = {}, set()

    def imagem(valor):
        """Converte o caminho antigo da foto para o novo."""
        v = (valor or "").strip()
        if v.startswith("/static/"):
            return v[1:]
        if v.startswith("/uploads/"):
            nome = v.split("/")[-1]
            if nome in enviadas:
                return enviadas[nome]
            local = os.path.join(a.fotos, nome)
            if not os.path.isfile(local):
                faltando.add(nome)
                return ""
            enviadas[nome] = sb.enviar_foto(local, nome)
            print("  foto enviada:", nome)
            return enviadas[nome]
        return v

    # configurações
    print("Configurações…")
    cfg = []
    for r in linhas("settings", "key"):
        if r["key"].startswith("_"):
            continue
        v = imagem(r["value"]) if r["key"] in IMG_SETTINGS else r["value"]
        cfg.append({"key": r["key"], "value": v})
    sb.upsert_settings(cfg)
    print(f"  {len(cfg)} configurações")

    for tabela, (cols, imgs) in TABELAS.items():
        print(f"{tabela}…")
        sb.limpar(tabela)
        novas = []
        for r in linhas(tabela):
            n = {c: r.get(c, "" if c not in ("ordem", "dia", "mes") else 0) for c in cols}
            for c in imgs:
                n[c] = imagem(n[c])
            if tabela in ("galeria", "galeria_eventos") and not n["foto"]:
                print("  (pulada: foto não encontrada)")
                continue
            novas.append(n)
        sb.inserir(tabela, novas)
        print(f"  {len(novas)} registros")

    # festas e suas fotos
    print("festas…")
    sb.limpar("festas")  # apaga as fotos junto (cascata)
    festas = linhas("festas", "ano desc, ordem, id")
    fotos_antigas = linhas("festa_fotos", "ordem, id")
    total_fotos = 0
    for f in festas:
        novo = sb.inserir("festas", [{"ano": f["ano"], "titulo": f["titulo"], "periodo": f.get("periodo", ""),
                                      "descricao": f.get("descricao", ""), "ordem": f.get("ordem", 0)}])[0]
        fl = []
        for p in fotos_antigas:
            if p["festa_id"] != f["id"]:
                continue
            arq = imagem(p["arquivo"])
            if arq:
                fl.append({"festa_id": novo["id"], "arquivo": arq, "legenda": p.get("legenda", ""), "ordem": p.get("ordem", 0)})
        sb.inserir("festa_fotos", fl)
        total_fotos += len(fl)
    print(f"  {len(festas)} festas, {total_fotos} fotos")

    if faltando:
        print("\nAviso: estas fotos estavam no cadastro mas não foram achadas na pasta de fotos:", ", ".join(sorted(faltando)))
    print("\nPronto!" + (" (modo teste: nada foi enviado)" if a.teste else " Abra o site e confira."))


if __name__ == "__main__":
    main()
