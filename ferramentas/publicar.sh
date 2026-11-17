#!/usr/bin/env bash
# Gera o site e envia para a branch "site" do GitHub.
# A Hostinger publica automaticamente cada envio dessa branch em dgaimoveis.com.
# Uso:  ferramentas/publicar.sh "Descrição da alteração"
# RODAPE_COMMIT (opcional): linhas de autoria para o fim da mensagem do commit.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PUB="${PUB:-$(dirname "$RAIZ")/dga-publicacao}"
MSG="${1:-Atualiza o site}"
RODAPE=$'\n\n'"${RODAPE_COMMIT:-Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>}"

cd "$RAIZ"
git config user.name > /dev/null || git config user.name "Claude"
git config user.email > /dev/null || git config user.email "noreply@anthropic.com"

# cópia de trabalho da branch "site" (criada na primeira vez, por exemplo num clone novo do repositório)
if ! git -C "$PUB" rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  git fetch -q --depth 50 origin "+refs/heads/site:refs/remotes/origin/site"
  git worktree prune
  git worktree add -q -B site "$PUB" origin/site
fi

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
  echo "Arquivos alterados:"; git show --stat --format= HEAD | tail -1 | sed 's/^/  /'
fi
git -c push.negotiate=true push -q origin site

# guarda também o código-fonte (branch main)
cd "$RAIZ"
git add -A
git diff --cached --quiet || git commit -q -m "$MSG$RODAPE"
git -c push.negotiate=true push -q origin HEAD:main
echo "Publicado."
