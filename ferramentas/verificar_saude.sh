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
# cadastro diário de imóvel (tarefa "Cadastro Site DGA Imóveis": 04:01, revisões 05:01 e 06:01)
# PAUSADO a pedido do cliente em 22/11/2026 (workflow desativado no GitHub): só confere se continua parado.
ESTADO_CAD="$(gh api "repos/${REPO}/actions/workflows/cadastro-diario.yml" --jq .state 2>&1)" || ESTADO_CAD="erro ${ESTADO_CAD}"
if [ "$ESTADO_CAD" != "active" ]; then
  echo "CADASTRO: pausado a pedido do cliente (workflow ${ESTADO_CAD}); nenhum imóvel novo entra no site."
else
CAD="$(gh api "repos/${REPO}/actions/workflows/cadastro-diario.yml/runs?per_page=10" \
  --jq '[.workflow_runs[] | select(.event == "schedule")][0] | "\(.status) \(.conclusion) \(.created_at) \(.html_url)"' 2>&1)" || CAD="erro ${CAD}"
echo "Cadastro, última execução agendada: ${CAD}"
case "$CAD" in
  *" success "*) ;;
  *) echo "FALHA cadastro: a última execução agendada do cadastro diário não terminou com sucesso."; PROBLEMAS=1 ;;
esac
node -e "
const r = (() => { try { return require('./data/importados.json'); } catch (e) { return { dias: {} }; } })();
const d = (r.dias || {})['${HOJE}'];
if (!d) { console.log('FALHA cadastro: nenhum registro do cadastro de hoje em data/importados.json'); process.exit(1); }
const ims = require('./data/imoveis.json');
const im = d.novo && ims.find((i) => i.codigo === d.novo.codigo);
console.log('CADASTRO hoje: ' + (im ? 'cód. ' + im.codigo + ', ' + im.tipo.toLowerCase() + ' no ' + im.bairro + ', ' + im.fotos.length + ' fotos, https://dgaimoveis.com/' + parseInt(im.codigo, 10) + '/imoveis/' + im.slug : 'nenhum imóvel novo dentro das regras')
  + ' | atualização: ' + (d.atualizado && d.atualizado.codigo ? 'cód. ' + d.atualizado.codigo + ' (' + (d.atualizado.mudancas || []).join(', ') + ')' : 'nenhuma')
  + ((d.correcoes || []).length ? ' | correções: ' + d.correcoes.join('; ') : ''));
" || PROBLEMAS=1

fi

[ "$PROBLEMAS" = 0 ] && echo "RESULTADO=ok" || echo "RESULTADO=falha"
exit "$PROBLEMAS"
