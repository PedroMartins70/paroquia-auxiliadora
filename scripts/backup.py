#!/usr/bin/env python3
"""Salva uma cópia (JSON) de todas as tabelas do site, exceto a lista de administradores.
Roda toda semana pelo GitHub Actions e guarda o resultado como 'artefato' privado por 90 dias."""
import json, os, sys
from datetime import date
from urllib.request import Request, urlopen

TABELAS = ["settings", "padres", "pastorais", "galeria", "galeria_eventos", "avisos",
           "festas", "festa_fotos", "horarios", "eventos", "leituras"]
url = os.environ.get("SUPABASE_URL", "").rstrip("/")
key = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
if not url or not key:
    sys.exit("Faltam os segredos SUPABASE_URL e SUPABASE_SERVICE_KEY.")
h = {"apikey": key}
if key.startswith("eyJ"):
    h["Authorization"] = "Bearer " + key
dump = {"gerado_em": date.today().isoformat()}
for t in TABELAS:
    with urlopen(Request(f"{url}/rest/v1/{t}?select=*&limit=10000", headers=h), timeout=60) as r:
        dump[t] = json.loads(r.read())
    print(t, len(dump[t]))
os.makedirs("backup", exist_ok=True)
with open(f"backup/paroquia-{date.today().isoformat()}.json", "w", encoding="utf-8") as f:
    json.dump(dump, f, ensure_ascii=False, indent=1)
