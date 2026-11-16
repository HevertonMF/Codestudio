# Gera web/dados.js e web/ui_es.js a partir de treino_entrevista.py + banco_extra.json + ocultos.json
# + comportamentais.json + traducoes_es.json (conteúdo em espanhol) + ui_es.json (interface em espanhol).
# Rode depois de mudar problemas/perguntas/traduções.
import json, os
import treino_entrevista as t

def ler(nome, padrao):
    arq = os.path.join(t.PASTA, nome)
    return json.load(open(arq, encoding="utf-8")) if os.path.exists(arq) else padrao

comp = ler("comportamentais.json", [])
es = ler("traducoes_es.json", {"problemas": {}, "perguntas": {}, "comportamentais": {}})
ui_es = ler("ui_es.json", {})

problemas = [dict(p, **({"es": es["problemas"][p["nome_funcao"]]} if p["nome_funcao"] in es["problemas"] else {}))
             for p in t.PROBLEMAS]
perguntas = []
for i, (a, b, c, e) in enumerate(t.PERGUNTAS):
    q = dict(pergunta=a, opcoes=b, resposta=c, explicacao=e)
    if str(i) in es["perguntas"]: q["es"] = es["perguntas"][str(i)]
    perguntas.append(q)
comport = [dict(q, **({"es": es["comportamentais"][str(i)]} if str(i) in es["comportamentais"] else {}))
           for i, q in enumerate(comp)]

d = {"problemas": problemas, "perguntas": perguntas, "comportamentais": comport}
web = os.path.join(t.PASTA, "web")
with open(os.path.join(web, "dados.js"), "w", encoding="utf-8") as f:
    f.write("window.DADOS = " + json.dumps(d, ensure_ascii=False, indent=1) + ";\n")
with open(os.path.join(web, "ui_es.js"), "w", encoding="utf-8") as f:
    f.write("window.UI_ES = " + json.dumps(ui_es, ensure_ascii=False, indent=1) + ";\n")
ocultos = sum(len(p.get("ocultos", [])) for p in t.PROBLEMAS)
tem_es = sum("es" in x for x in problemas + perguntas + comport)
print(f"{web}: {len(problemas)} problemas, {ocultos} testes ocultos, {len(perguntas)} perguntas, "
      f"{len(comport)} comportamentais; {tem_es} itens com espanhol, {len(ui_es)} textos de interface em espanhol")
