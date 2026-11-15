# DGA Imóveis — site novo

Marca: **DGA Imóveis — A sua imobiliária em Minas Gerais**. Símbolo: azulejo com serras mineiras e sol de ipê (`assets/img/favicon.svg`); imagem de compartilhamento em `assets/img/og-dga.png`. Para voltar a usar a logomarca antiga em imagem, troque `"logoModo": "texto"` por `"imagem"` em `data/site.json`.

Site estático, sem banco de dados, pronto para qualquer hospedagem (Apache, Nginx, Netlify, Vercel, Hostinger, Locaweb etc.).

## Estrutura

```
site/                  ← PASTA PARA PUBLICAR (já gerada)
data/
  site.json            ← contatos, textos institucionais, bancos, links úteis, filtros
  imoveis.json         ← todos os imóveis (edite aqui)
  dicionario.json      ← 230 termos do dicionário imobiliário
src/assets/            ← CSS, JavaScript e imagens-fonte
ferramentas/
  melhorar_imagens.py  ← aumenta a nitidez das fotos e da logomarca
build.js               ← gera a pasta site/ a partir dos dados
```

## Publicar

1. Envie **o conteúdo da pasta `site/`** para a raiz do domínio (por FTP ou pelo painel da hospedagem).
2. Em Apache, o arquivo `.htaccess` já:
   - redireciona os endereços antigos (`imoveis.php`, `quem-somos.php`, `contato.php`, `privacy.php` etc.) para as páginas novas, preservando o Google;
   - mantém o **mesmo formato de endereço dos imóveis** do site antigo (ex.: `/9/imoveis/venda-apartamento-3-quartos-alvaro-camargos-belo-horizonte-mg`). Se o domínio antigo continuar com vocês, aponte-o para a mesma hospedagem e redirecione para o novo: os links antigos levam direto às páginas novas.
3. `sitemap.xml` e `robots.txt` já estão prontos. Cadastre o sitemap no Google Search Console.

### Hostinger (ou qualquer hospedagem com PHP) — domínio novo

Use o arquivo **dga-site-hostinger.zip**: ele traz exatamente o que vai no `public_html`.

1. Compre o domínio (Registro.br ou a própria Hostinger) **no CNPJ/CPF da DGA**, e adicione-o ao seu plano no hPanel.
2. hPanel → **Gerenciador de Arquivos** → `public_html`. Apague o arquivo padrão da Hostinger (`default.php` ou `index.html`), se houver.
3. **Upload** do `dga-site-hostinger.zip` → botão direito → **Extrair** direto em `public_html` (não numa subpasta). Apague o zip.
4. Ative o SSL gratuito (**Segurança → SSL**).
5. Abra `https://SEU-DOMINIO/instalar-XXXXXX.php` (o nome exato, com um código aleatório, aparece no Gerenciador de Arquivos), confira o domínio e clique em **Instalar**. Ele:
   - grava o domínio novo em todas as páginas (endereços, Google, compartilhamento, sitemap);
   - copia as 31 fotos e a logomarca do site antigo para a sua hospedagem, ampliadas e com nitidez (originais em `admin/imovel/original/`);
   - se apaga sozinho ao terminar.

Faça o passo 5 enquanto o site antigo ainda estiver no ar, porque as fotos são copiadas de lá. Até a instalação, o site já funciona: as fotos que ainda não estão na hospedagem são buscadas no site antigo e, se nem lá existirem, aparece o quadro "Foto em atualização".

Estrutura enviada: `index.html`, páginas `.html`, pastas dos imóveis (`1/`, `2/`, `4/` … `9/imoveis/`), `assets/` (CSS, JS, ícone), `.htaccess`, `sitemap.xml`, `robots.txt`, `instalar-XXXXXX.php`. Depois da instalação surgem `admin/imovel/mini/` (fotos) e `img/` (logomarca).

Se quiser fixar o domínio sem o instalador: preencha `"dominio"` em `data/site.json` (ex.: `"https://www.dgaimoveis.com.br"`) e rode `node build.js`.

### Endereço próprio em 2 minutos (grátis, 24 horas, com HTTPS)

1. Acesse **app.netlify.com/drop** e crie uma conta gratuita.
2. Arraste a pasta `site/` para a página. O Netlify gera na hora um endereço como `https://nome-aleatorio.netlify.app`.
3. Em *Site configuration → Change site name*, troque para algo como `dga-imoveis-bh` → `https://dga-imoveis-bh.netlify.app`.
4. Para usar um domínio próprio: *Domain management → Add a domain*. Como o Netlify não roda PHP, preencha antes `"dominio"` em `data/site.json`, rode `python3 ferramentas/melhorar_imagens.py` (traz as fotos) e `node build.js`.

O arquivo `_redirects` faz no Netlify (e no Cloudflare Pages) os mesmos redirecionamentos do `.htaccess`.
Se alguma foto do servidor antigo sair do ar, o site mostra um quadro "Foto em atualização" em vez de imagem quebrada.

Para ver no computador antes de publicar: abra `site/index.html` no navegador, ou rode `npx serve site`.

## Nitidez das fotos e da logomarca (importante)

O site já melhora a nitidez **no navegador** automaticamente:
- fotos exibidas maiores do que a resolução original são reamostradas em alta qualidade e recebem máscara de nitidez (quando as fotos estão no mesmo domínio do site);
- fotos vindas de outro domínio recebem um filtro de nitidez na exibição.

Para o resultado definitivo (arquivos novos, ampliados até 4x, com nitidez em dois estágios), rode **no seu computador**:

```bash
pip install pillow
python3 ferramentas/melhorar_imagens.py          # baixa as fotos do site atual e trata
node build.js                                     # regera o site usando as fotos tratadas
```

- Se tiver os **arquivos originais** das fotos (pasta `admin/imovel/` do servidor antigo, por FTP), use-os, pois o resultado fica melhor que partir das miniaturas: `python3 ferramentas/melhorar_imagens.py --origem caminho/da/pasta`
- Ampliação por IA (opcional): instale o [Real-ESRGAN ncnn](https://github.com/xinntao/Real-ESRGAN/releases) e rode com `--esrgan caminho/realesrgan-ncnn-vulkan`.
- As fotos tratadas vão para `src/assets/img/imoveis/` (WebP) e a logo para `src/assets/img/logo-hd.png`. O gerador usa essas versões automaticamente.

## Cadastrar ou editar imóveis

Edite `data/imoveis.json` e rode `node build.js` (Node 18+). Cada imóvel aceita:

| Campo | Exemplo |
|---|---|
| `codigo`, `slug` | `"9"`, `"venda-apartamento-3-quartos-..."` |
| `titulo`, `tipo`, `subtipo`, `finalidade` | `"Apartamento"`, `"Residencial"` |
| `transacoes` | `["venda"]`, `["locacao"]` ou `["venda","locacao"]` |
| `precoVenda`, `precoLocacao`, `condominio`, `iptu` | números, sem pontos |
| `bairro`, `cidade`, `regiao`, `endereco` | |
| `areas`, `areaPrincipal`, `areaTerreno` | `{ "privativa": 70, "total": 120 }` |
| `quartos`, `suites`, `banheiros`, `vagas`, `vagasCobertas` | |
| `aceitaFinanciamento`, `estudaPermuta`, `emCondominio` | `true`/`false` |
| `destaque`, `oportunidade` | aparecem nas seções da página inicial |
| `descricao` | lista de parágrafos |
| `caracteristicas` | grupos: `{ "Acabamento": [...], "Instalações": [...] }` |
| `fotos` | nomes dos arquivos em `admin/imovel/mini/` |

Filtros, contagens, bairros, cidades e sugestões da busca se atualizam sozinhos a partir desse arquivo.

## Recursos

- **Busca inteligente** em linguagem natural: “apartamento 3 quartos até 900 mil no Álvaro Camargos com churrasqueira” vira filtros automaticamente. Tolera erros de digitação (“padre eustakio”).
- **Busca por código**, com prévia do imóvel antes de abrir.
- **Filtros facetados**: transação, tipo, cidade, região, bairro, valor, quartos, suítes, banheiros, vagas, vagas cobertas, área, terreno, finalidade, financiamento, permuta, foto, condomínio e 31 características. Cada opção mostra quantos imóveis restam; opções sem resultado ficam desativadas.
- Quando nada é encontrado, o site sugere qual filtro remover e quantos imóveis aparecem sem ele.
- Endereço da busca compartilhável (os filtros ficam na URL), ordenação, grade ou lista, “mostrar mais”.
- Cards com carrossel de fotos, favoritos (sem cadastro), página do imóvel com galeria em tela cheia, ficha completa, mapa, simulação de financiamento, agendamento de visita e proposta.
- Simulador Price e SAC com link para 8 bancos.
- Formulários (contato, ligamos para você, visita, proposta, anuncie, trabalhe conosco) enviam pelo **WhatsApp (31) 97121-9659** com a mensagem pronta. Para receber por e-mail, troque `data-wa` por um serviço como Formspree.
- SEO: títulos e descrições por página, Open Graph, dados estruturados (schema.org), sitemap.
- Acessível: navegação por teclado, foco visível, leitores de tela, movimento reduzido.

## Pontos para revisar nos dados (vieram assim do site antigo)

- **Cód. 2**: preço do anúncio R$ 850.000, mas título e descrição dizem R$ 800.000.
- **Cód. 8**: preço R$ 490.000, descrição diz R$ 550.000. Título com 2 suítes, descrição com 3. A cidade estava cadastrada como Belo Horizonte, mas o título diz Funilândia (usei Funilândia). Área privativa (230 m²) maior que a construída (220 m²).
- **Cód. 7**: cidade cadastrada Belo Horizonte, título diz Parque das Borboletas, Lagoa Santa (usei Lagoa Santa). Parcelas: 81 pagas + 79 restantes não somam as 156 informadas.
- **Cód. 6**: ficha com 1 banheiro e 1 vaga; título e descrição falam em 2. Bairro Arpoador, descrição cita a região do Cabral.
- **Cód. 5**: bairro (Padre Eustáquio) só aparecia no título; foi preenchido no cadastro.
- **Cód. 9**: área privativa de 70 m² e “área livre de 70 metros” na descrição.
- **Cód. 001**: bairro não informado no cadastro.

- **Descrições**: o texto de cada imóvel foi reescrito a partir das informações do anúncio antigo, mantendo todos os dados (cômodos, valores, condições, localização). Confira se quer manter a redação original palavra por palavra.
- **Galerias**: o Cód. 9 está com 10 fotos; os demais, com as 3 fotos que o site antigo expõe na listagem. Se houver mais fotos no sistema antigo, acrescente os nomes dos arquivos em `fotos`.

## O que mudou em relação ao site antigo

- “Área do cliente” (login) virou **Meus favoritos**, que funciona sem cadastro. O login antigo dependia do sistema da Code49.
- O crédito “Desenvolvido por CODE 49” saiu do rodapé, já que o site novo não é deles; o link continua em Links úteis.
- Notícias e Depoimentos não tinham conteúdo no site antigo; as seções continuam, prontas para receber conteúdo.
