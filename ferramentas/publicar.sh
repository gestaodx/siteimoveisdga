#!/usr/bin/env bash
# Gera o site e envia para a branch "site" do GitHub.
# A Hostinger publica automaticamente cada envio dessa branch em dgaimoveis.com.
# Uso:  ferramentas/publicar.sh "Descrição da alteração"
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PUB="${PUB:-$(dirname "$RAIZ")/dga-publicacao}"
MSG="${1:-Atualiza o site}"
RODAPE=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01TdscTiFqAB5ym9d7B9YAsp'

cd "$RAIZ"
node build.js

# espelha site/ na cópia da branch "site" (sem o arquivo da Netlify)
find "$PUB" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -a site/. "$PUB"/
rm -f "$PUB/_redirects"

cd "$PUB"
git add -A
if git diff --cached --quiet; then
  echo "Site publicado já está igual a esta versão."
else
  git commit -q -m "$MSG$RODAPE"
  echo "Arquivos alterados:"; git show --stat --format= HEAD | sed 's/^/  /'
fi
git push -q origin site

# guarda também o código-fonte (branch main)
cd "$RAIZ"
git add -A
git diff --cached --quiet || git commit -q -m "$MSG$RODAPE"
git push -q origin main
echo "Publicado."
