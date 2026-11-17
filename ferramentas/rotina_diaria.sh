#!/usr/bin/env bash
# DGA Imóveis — manutenção diária de SEO/GEO, sem IA:
#   1. libera os itens do dia que já estão prontos na fila (data/seo.json);
#   2. monta a lista do dia com palavras-chave, títulos e descrições novas (seo/ULTIMO.md);
#   3. gera e confere o site;
#   4. publica (branch "site" → Hostinger) e guarda tudo no GitHub (branch main).
# Roda sozinha todo dia pelo GitHub Actions (.github/workflows/seo-diario.yml); também pode ser chamada à mão.
# Uso:  ferramentas/rotina_diaria.sh [--data=AAAA-MM-DD] [--forcar]
# Se a conferência achar erro, nada é publicado e o script termina com erro.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"
TMP="${RUNNER_TEMP:-/tmp}"

node ferramentas/seo_diario.js "$@" | tee "$TMP/seo-do-dia.txt"
node ferramentas/seo_ideias.js "$@" | tee -a "$TMP/seo-do-dia.txt"
node build.js > /dev/null
python3 testes/auditar.py site > "$TMP/seo-auditoria.txt" || true
if ! grep -q '^Resumo: 0 erros' "$TMP/seo-auditoria.txt"; then
  echo "CONFERÊNCIA COM ERROS: nada foi publicado."
  grep -E '^(ERRO|Resumo)' "$TMP/seo-auditoria.txt" | head -20
  exit 1
fi
echo "Conferência do site: $(tail -1 "$TMP/seo-auditoria.txt")"

DIA="$(sed -n 's/^ROTINA SEO\/GEO \([0-9-]*\).*/\1/p' "$TMP/seo-do-dia.txt")"
RESUMO="$(sed -n 's/^RESUMO=//p' "$TMP/seo-do-dia.txt")"
ferramentas/publicar.sh "SEO do dia ${DIA}: ${RESUMO} e lista de palavras-chave"
grep '^REABASTECER=' "$TMP/seo-do-dia.txt"
