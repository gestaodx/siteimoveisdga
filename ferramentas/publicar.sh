#!/usr/bin/env bash
# Gera o site e envia para a branch "site" do GitHub.
# A Hostinger publica automaticamente cada envio dessa branch em dgaimoveis.com.
# Uso:  ferramentas/publicar.sh "Descrição da alteração"
# RODAPE_COMMIT (opcional): linhas de autoria para o fim da mensagem do commit.
#   Definida e vazia (RODAPE_COMMIT=""), o commit sai sem rodapé (é o caso da rotina automática do GitHub).
# PUB (opcional): pasta da cópia de trabalho da branch "site".
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PUB="${PUB:-$(dirname "$RAIZ")/dga-publicacao}"
MSG="${1:-Atualiza o site}"
RODAPE_PADRAO=$'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01TdscTiFqAB5ym9d7B9YAsp'
RODAPE="${RODAPE_COMMIT-$RODAPE_PADRAO}"
[ -n "$RODAPE" ] && RODAPE=$'\n\n'"$RODAPE"

cd "$RAIZ"
git config user.name > /dev/null || git config user.name "Claude"
git config user.email > /dev/null || git config user.email "noreply@anthropic.com"
PROFUNDIDADE=""
[ "$(git rev-parse --is-shallow-repository)" = "true" ] && PROFUNDIDADE="--depth 50"

# 1. traz o que já está no GitHub (a rotina diária automática também publica) antes de gerar o site
git fetch -q $PROFUNDIDADE origin "+refs/heads/main:refs/remotes/origin/main"
if ! git merge-base --is-ancestor origin/main HEAD 2> /dev/null; then
  echo "Juntando com as alterações que já estão no GitHub (branch main)..."
  if ! git rebase -q --autostash origin/main; then
    git rebase --abort || true
    echo "ERRO: a cópia local e o GitHub mudaram os mesmos arquivos. Resolva com 'git pull --rebase origin main' e publique de novo."
    exit 1
  fi
fi

# cópia de trabalho da branch "site" (criada na primeira vez, por exemplo num clone novo do repositório)
git fetch -q $PROFUNDIDADE origin "+refs/heads/site:refs/remotes/origin/site"
if ! git -C "$PUB" rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  git worktree prune
  git worktree add -q -B site "$PUB" origin/site
else
  git -C "$PUB" reset -q --hard origin/site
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
git -c push.negotiate=true push -q origin HEAD:site

# guarda também o código-fonte (branch main)
cd "$RAIZ"
git add -A
git diff --cached --quiet || git commit -q -m "$MSG$RODAPE"
git -c push.negotiate=true push -q origin HEAD:main
echo "Publicado."
