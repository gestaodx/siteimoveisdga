#!/usr/bin/env bash
# DGA Imóveis — verificação diária da rotina de SEO/GEO (lado do GitHub).
# Confere se a rotina automática rodou hoje e publicou, e diz qual página nova deve estar na Hostinger.
# Uso:  ferramentas/verificar_saude.sh        (sai com erro se algo falhou)
set -uo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"
REPO="gestaodx/siteimoveisdga"
HOJE="$(TZ=America/Sao_Paulo date +%F)"
PROBLEMAS=0

echo "VERIFICAÇÃO ${HOJE}"
if ! git fetch -q origin main site 2> /tmp/saude-git.txt; then
  echo "FALHA GitHub: não consegui ler o repositório ($(head -1 /tmp/saude-git.txt))"; PROBLEMAS=1
fi
git pull -q --rebase --autostash origin main 2> /dev/null || true

RUN="$(gh run list -R "$REPO" --workflow seo-diario.yml --limit 1 --json conclusion,status,createdAt,url \
  --jq '.[0] | "\(.status) \(.conclusion) \(.createdAt) \(.url)"' 2>&1)" || { echo "FALHA GitHub Actions: ${RUN}"; PROBLEMAS=1; RUN=""; }
[ -n "$RUN" ] && echo "Última execução: ${RUN}"
case "$RUN" in
  *" success "*) ;;
  "") ;;
  *) echo "FALHA GitHub Actions: a última execução não terminou com sucesso."; PROBLEMAS=1 ;;
esac

if git log origin/main --since="${HOJE}T00:00:00-03:00" --format=%s | grep -q "^SEO do dia ${HOJE}"; then
  echo "Rotina de hoje: publicada."
else
  echo "FALHA rotina: nenhum commit \"SEO do dia ${HOJE}\" no GitHub."; PROBLEMAS=1
fi

# páginas que entraram hoje: devem existir na Hostinger (conferir pela API de arquivos)
node -e "
const h = require('./data/seo-historico.json').find((x) => x.data === '${HOJE}');
const itens = (h && h.itens) || [];
itens.forEach((i) => console.log('ESPERADO ' + i.endereco.replace('https://dgaimoveis.com/', '') + '.html'));
if (h) console.log('FILA guia=' + h.fila.guiaNaFila + ' buscasProntas=' + h.fila.buscasProntas);
"
[ "$PROBLEMAS" = 0 ] && echo "RESULTADO=ok" || echo "RESULTADO=falha"
exit "$PROBLEMAS"
