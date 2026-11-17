#!/usr/bin/env bash
# DGA Imóveis — manutenção diária de SEO/GEO: libera os itens do dia, confere o site e publica.
# Uso:  ferramentas/rotina_diaria.sh
# Se a conferência achar erro, nada é publicado e o script termina com erro.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

node ferramentas/seo_diario.js "$@" | tee /tmp/seo-do-dia.txt
node build.js > /dev/null
python3 testes/auditar.py site > /tmp/seo-auditoria.txt || true
if ! grep -q '^Resumo: 0 erros' /tmp/seo-auditoria.txt; then
  echo "CONFERÊNCIA COM ERROS: nada foi publicado."
  grep -E '^(ERRO|Resumo)' /tmp/seo-auditoria.txt | head -20
  exit 1
fi
echo "Conferência do site: $(tail -1 /tmp/seo-auditoria.txt)"

DIA="$(sed -n 's/^ROTINA SEO\/GEO \([0-9-]*\).*/\1/p' /tmp/seo-do-dia.txt)"
RESUMO="$(sed -n 's/^RESUMO=//p' /tmp/seo-do-dia.txt)"
ferramentas/publicar.sh "SEO do dia ${DIA}: ${RESUMO}"
grep '^REABASTECER=' /tmp/seo-do-dia.txt
