#!/usr/bin/env bash
# DGA Imóveis — tarefa "Cadastro Site DGA Imóveis": 1 imóvel novo + atualização de 1 imóvel por dia, sem IA.
#   1. ferramentas/importar_proprietario.js escolhe o anúncio, limpa contato/endereço do dono e grava o cadastro;
#   2. gera e confere o site (se a conferência achar erro no imóvel novo, ele é descartado e entra o próximo);
#   3. publica (branch "site" → Hostinger) e guarda no GitHub (branch main);
#   4. confere no ar a página do imóvel e as fotos (o importador de fotos da Hostinger roda a cada 5 minutos).
# Roda pelo GitHub Actions (.github/workflows/cadastro-diario.yml) às 04:01, com revisões às 05:01 e 06:01
# que só refazem o que faltou ou falhou. Na revisão final (--final), fotos que não chegaram saem do cadastro.
# Uso:  ferramentas/cadastro_diario.sh [--simular] [--forcar] [--final]
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"
TMP="${RUNNER_TEMP:-/tmp}"
SAIDA="$TMP/cadastro.txt"
SIMULAR=""; FORCAR=""; FINAL=""
CONFERIR=""
for a in "$@"; do case "$a" in --simular) SIMULAR=1 ;; --forcar) FORCAR=1 ;; --final) FINAL=1 ;; --conferir=*) CONFERIR="${a#--conferir=}" ;; esac; done
HOJE="$(TZ=America/Sao_Paulo date +%F)"
DOM="https://dgaimoveis.com"
val() { sed -n "s/^$1=//p" "$SAIDA" | tail -1; }
conferir_site() {
  python3 ferramentas/formatar_imoveis.py
  node build.js > /dev/null
  python3 testes/auditar.py site > "$TMP/cadastro-auditoria.txt" || true
  grep -q '^Resumo: 0 erros' "$TMP/cadastro-auditoria.txt"
}

# só a conferência no ar de um imóvel já publicado (teste): --conferir=<código>
if [ -n "$CONFERIR" ]; then SALTAR=1; else SALTAR=""; fi

if [ -n "$SIMULAR" ]; then
  node ferramentas/importar_proprietario.js --simular ${FORCAR:+--forcar}
  exit 0
fi

# ---------- 1 e 2: cadastro, atualização e conferência ----------
PUBLICAR=0; REGISTRO=0; RESUMO=""
for tentativa in 1 2 3 4; do
  [ -n "$SALTAR" ] && break
  node ferramentas/importar_proprietario.js ${FORCAR:+--forcar} | tee "$SAIDA"
  FORCAR=""
  NOVO_ID="$(val NOVO_ID)"; NOVO_AGORA="$(val NOVO_AGORA)"
  [ "$(val REGISTRO)" = 1 ] && REGISTRO=1
  [ "$(val MUDOU)" = 1 ] || break
  if conferir_site; then PUBLICAR=1; break; fi
  echo "CONFERÊNCIA COM ERROS (tentativa ${tentativa}):"; grep -E '^(ERRO|Resumo)' "$TMP/cadastro-auditoria.txt" | head -10
  git checkout -- data/imoveis.json
  git checkout -- data/importados.json 2> /dev/null || true
  if [ "$NOVO_AGORA" = 1 ] && [ -n "$NOVO_ID" ]; then
    # o imóvel novo quebrou a conferência: descarta este anúncio e tenta o próximo da lista
    node ferramentas/importar_proprietario.js --pular="$NOVO_ID" --motivo="erro na conferência do site"
    REGISTRO=1
    continue
  fi
  echo "ERRO: a conferência falhou por outro motivo; nada foi publicado."; echo "RESULTADO=falha"; exit 1
done
[ -z "$SALTAR" ] && RESUMO="$(val RESUMO)"

# ---------- 3: publicação ----------
if [ "$PUBLICAR" = 1 ] || [ "$REGISTRO" = 1 ]; then
  ferramentas/publicar.sh "Cadastro do dia ${HOJE}: ${RESUMO}"
fi

# ---------- 4: conferência no ar ----------
codigo_hoje() { node -e "const d=(require('./data/importados.json').dias||{})['${HOJE}']||{};console.log(d.novo&&d.novo.codigo||'')" 2> /dev/null || true; }
NOVO="${CONFERIR:-$(codigo_hoje)}"
STATUS=0
if [ -z "$NOVO" ]; then
  echo "Hoje não entrou imóvel novo (${RESUMO:-sem resumo})."
else
  read -r URL NFOTOS < <(node -e "
    const im=require('./data/imoveis.json').find(i=>i.codigo==='${NOVO}');
    console.log(im ? '${DOM}/'+parseInt(im.codigo,10)+'/imoveis/'+im.slug+' '+im.fotos.length : '- 0')")
  if [ "$URL" = "-" ]; then
    echo "AVISO: cód. ${NOVO} não está no cadastro."; STATUS=1
  else
    ok_pag=0
    for i in $(seq 1 20); do
      html="$(curl -fsS --max-time 30 "${URL}?v=$(date +%s)" 2> /dev/null || true)"
      if grep -q "data-imovel-cod=\"${NOVO}\"" <<< "$html"; then ok_pag=1; break; fi
      sleep 30
    done
    [ "$ok_pag" = 1 ] && echo "NO AR: ${URL}" || { echo "FALHA: a página ${URL} não abriu em 10 minutos (a Hostinger pode não ter publicado)."; STATUS=1; }

    # fotos: espera o importador da Hostinger (a cada 5 min) e confere uma por uma
    faltam=()
    for i in $(seq 1 6); do
      faltam=()
      while read -r f; do
        c="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "${DOM}/admin/imovel/mini/${f}?v=$(date +%s)")"
        [ "$c" = 200 ] || faltam+=("$f")
      done < <(node -e "require('./data/imoveis.json').find(i=>i.codigo==='${NOVO}').fotos.forEach(f=>console.log(f))")
      [ "${#faltam[@]}" = 0 ] && break
      echo "  fotos ainda chegando: faltam ${#faltam[@]} de ${NFOTOS} (nova conferência em 5 min)"
      sleep 300
    done
    if [ "${#faltam[@]}" = 0 ]; then
      echo "FOTOS: ${NFOTOS} de ${NFOTOS} no ar."
    elif [ -n "$FINAL" ] && [ -z "$SALTAR" ] && [ $((NFOTOS - ${#faltam[@]})) -ge 5 ]; then
      # revisão final: tira do cadastro as fotos que não chegaram, para a página não ficar com foto quebrada
      node ferramentas/importar_proprietario.js --remover-fotos="${NOVO}:$(IFS=,; echo "${faltam[*]}")"
      if conferir_site; then
        ferramentas/publicar.sh "Cadastro do dia ${HOJE}: cód. ${NOVO} sem ${#faltam[@]} foto(s) que não baixaram"
        echo "CORRIGIDO: ${#faltam[@]} foto(s) que não baixaram saíram do cód. ${NOVO}; ficaram $((NFOTOS - ${#faltam[@]}))."
      else
        git checkout -- data/imoveis.json data/importados.json
        echo "FALHA: ${#faltam[@]} de ${NFOTOS} fotos não chegaram e a correção não passou na conferência."; STATUS=1
      fi
    else
      echo "FALHA: ${#faltam[@]} de ${NFOTOS} fotos ainda não estão no ar (a revisão seguinte confere de novo)."; STATUS=1
    fi
  fi
fi
echo "RESUMO=${RESUMO}"
[ "$STATUS" = 0 ] && echo "RESULTADO=ok" || echo "RESULTADO=falha"
exit "$STATUS"
