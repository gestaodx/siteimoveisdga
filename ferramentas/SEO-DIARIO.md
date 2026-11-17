# SEO e GEO da DGA Imóveis: como funciona e como manter

Objetivo: o imóvel certo aparecer para quem pesquisa no Google (busca, Visão geral de IA e Modo IA),
no Gemini e no ChatGPT, e a pessoa chegar ao WhatsApp da DGA.

## O que existe no site

- **Página de cada imóvel**: título e descrição gerados dos dados (`src/seo.js`), resumo em texto corrido,
  perguntas frequentes respondidas com os dados do anúncio, dados estruturados (`RealEstateListing`,
  `FAQPage`, `BreadcrumbList`) e fotos com texto alternativo descritivo.
- **Páginas de busca** (`/venda/...`, `/aluguel/...`): cidade, bairro, tipo, faixa de preço e característica.
  Ficam em `data/seo.json` → `paginas`. Só entram no Google quando têm imóveis suficientes (`minimo`).
- **Guia do comprador** (`/guia/...`): uma pergunta por página, com resposta direta no primeiro parágrafo,
  fonte oficial e data. Fica em `data/seo.json` → `guia`.
- **Arquivos para buscadores**: `sitemap.xml` (com fotos e datas), `robots.txt` (libera Googlebot, Bingbot,
  OAI-SearchBot, ChatGPT-User, GPTBot, PerplexityBot e outros), `llms.txt` e a chave do IndexNow.
- **IndexNow**: o `seo-ping.php` roda na Hostinger a cada hora e avisa o Bing quando uma página entra ou muda.

## Rotina diária automática (sem IA)

Roda sozinha todo dia às 06:17 (Brasília) pelo GitHub Actions (`.github/workflows/seo-diario.yml`).
Para rodar na hora: no GitHub, aba **Actions** → **SEO diário** → **Run workflow**. À mão, numa cópia do
repositório: `ferramentas/rotina_diaria.sh`.

1. `seo_diario.js` libera 1 resposta do guia e até 2 páginas de busca que tenham imóveis, e grava o que
   entrou no ar em `data/seo-historico.json`.
2. `seo_ideias.js` monta a **lista do dia**: 12 palavras-chave novas, cada uma com título (até 66
   caracteres) e descrição (até 155), estoque correspondente, persona, prioridade e onde usar.
   Combina o banco fixo `data/seo-banco.json` (23 cidades da Grande BH, 70 bairros de BH e Contagem, tipos,
   características e faixas de preço das personas, temas do guia) com o estoque do dia. Não repete
   palavras dos dias anteriores (`data/seo-ideias.json`) nem as que já têm página no site.
   - `seo/ULTIMO.md`: a lista de hoje (no GitHub e no resumo de cada execução em Actions).
   - `seo/diario/AAAA-MM-DD.md`: a lista de cada dia.
   - `seo/palavras-chave.csv`: todas as listas, para abrir no Excel ou no Google Planilhas.
3. Gera o site e roda `testes/auditar.py`. Com erro, nada é publicado e a execução fica vermelha em Actions.
4. `publicar.sh` envia para o GitHub; a Hostinger publica sozinha em cerca de 1 minuto. O `seo-ping.php`
   avisa o Bing (IndexNow) na hora seguinte.

Rodar duas vezes no mesmo dia não libera nada de novo. O `publicar.sh` sempre traz antes o que já está no
GitHub, então publicar à mão e a rotina automática não brigam.

Como usar a lista do dia: prioridade **alta** tem imóvel no estoque (usar no texto do anúncio, nas
legendas das fotos, nos portais e em posts no Perfil da Empresa no Google); "pode virar página de busca"
indica combinação com 2 ou mais imóveis ainda sem página; prioridade **baixa** sem estoque é pista de
captação. Os temas do guia precisam de fatos conferidos em fonte oficial antes de virar resposta.

## Reabastecimento (só quando o script mostrar `REABASTECER=sim`)

Acontece mais ou menos a cada duas semanas. Escrever **15 novas respostas do guia** em `data/seo.json`
(no fim da lista `guia`, com `publicadoEm` e `atualizadoEm` vazios) e revisar a fila de páginas de busca.

Regras para cada resposta nova:

- Uma dúvida real de quem compra, vende ou aluga imóvel em Belo Horizonte, Contagem e região metropolitana.
  Usar as dores das personas do estudo de novembro de 2026: Rafael (primeiro imóvel, entrada, parcela,
  financiamento, casa com quintal em Contagem), Camila (trocar de imóvel, espaço para a família, rua
  segura, escola por perto) e Marcos (cobertura, privacidade, documentação, juros, escolha do corretor).
- Não repetir assunto que já existe no guia. Conferir os `slug` antes.
- Primeiro parágrafo: a resposta direta, em até 3 frases. Depois, 1 ou 2 parágrafos de detalhe e, se
  ajudar, uma lista curta.
- **Fatos conferidos em fonte oficial no dia** (Caixa, Receita Federal, Prefeitura, Planalto, CRECI, Banco
  Central). Valores, limites e alíquotas mudam: pesquisar antes de escrever, citar a fonte em `fontes` e
  escrever "Informação conferida em <mês> de <ano>". Sem fonte confiável, não publicar o número.
- Não inventar dados sobre bairros, preços médios ou valorização. Dados do estoque vêm do `imoveis.json`.
- Português simples, frases curtas, sem promessa de resultado e sem aconselhamento jurídico ou financeiro
  individual.
- Campos: `slug`, `pergunta`, `palavra` (a busca principal), `variantes` (2 a 4 buscas parecidas),
  `titulo` (até 66 caracteres com " | DGA Imóveis"), `descricao` (pode ficar vazia), `resposta` (lista de
  parágrafos), `lista` (ou `null`), `fontes`, `links` (para simulador, buscas e outras respostas), `persona`.

Páginas de busca novas: criar só para combinações que a DGA realmente trabalha (cidade, bairro, tipo,
faixa de preço). Não criar variações da mesma busca nem páginas para cidades sem perspectiva de imóveis.
O Google trata a produção em massa de páginas para variações de palavras-chave como spam; por isso existe
o limite `limiteBuscasPorImovel` e o `minimo` de imóveis por página.

Também vale, no reabastecimento, rever respostas antigas com valores (ITBI, Minha Casa Minha Vida, FGTS,
Imposto de Renda): se a regra mudou, corrigir o texto e atualizar `atualizadoEm`.

## Quando entra ou sai um imóvel

Nada a fazer para o SEO: o título, a descrição, as perguntas, o sitemap e as páginas de busca são refeitos
a cada publicação. Para um título diferente do automático, usar `"seo": { "titulo": "..." }` no imóvel.
Imóvel vendido ou alugado: tirar do `imoveis.json`; a página deixa de existir e o Bing é avisado.

## O que não fazer

- Não trocar títulos e descrições de páginas que já estão no ar sem motivo: mudança constante atrapalha.
- Não repetir palavras-chave em excesso nem criar texto só para robôs.
- Não bloquear robôs de busca no `robots.txt`.
- Não publicar nada com erro na conferência.

## Fora do site (só o dono consegue fazer)

- Google Search Console: verificar o domínio e enviar `https://dgaimoveis.com/sitemap.xml`.
- Perfil da Empresa no Google (Google Business Profile): endereço, telefone, horário, fotos e avaliações.
- Bing Webmaster Tools: importar do Search Console (o Copilot e outros assistentes usam o índice do Bing).
- Redirecionar o domínio antigo (dgaimoveisbh.com.br) para o novo, página por página (301).
