# Cadastro diário de imóvel (tarefa "Cadastro Site DGA Imóveis")

**PAUSADO em 22/11/2026, às 13h14, a pedido do cliente: "Não quero que nenhum imóvel seja colocado no site DGA Imóveis".**
O workflow "Cadastro diário de imóvel" está desativado no GitHub. Só volte a ativá-lo se o cliente pedir.

Autorizado pelo cliente em 20/11/2026: 1 imóvel novo e a atualização de 1 imóvel por dia, a partir da lista de
imóveis à venda em Belo Horizonte do portal Proprietário Direto. Roda sozinho, sem IA.

## Quando roda

| Horário (Brasília) | O que faz |
|---|---|
| 04:01 | cadastra o anúncio residencial mais recente ainda não usado, atualiza 1 já cadastrado, publica e confere no ar |
| 05:01 | revisão: refaz só o que faltou (portal fora do ar, nenhum anúncio, publicação que falhou) |
| 06:01 | revisão final: se alguma foto não baixou, ela sai do cadastro para a página não ficar com foto quebrada |

O GitHub pode atrasar o início em alguns minutos. A conferência das 09:07 (Claude) também olha o resultado.
O resumo de cada execução fica em Actions > "Cadastro diário de imóvel". O site mostra a situação em
https://dgaimoveis.com/cadastro.txt (fora do Google).

## Regras do cliente

- Nada do dono: nome, telefone, e-mail ou foto de perfil. Frases da descrição com telefone, e-mail, site,
  WhatsApp, nome do dono, "direto com o proprietário", corretagem ou endereço são retiradas.
- Sem mapa e sem endereço: o imóvel tem `semMapa: true` e só bairro e cidade.
- Fotos sem logomarca: usa o arquivo original enviado ao portal (a marca do portal só aparece na exibição deles).
  O importador da Hostinger reduz para 1600 px e acerta a orientação de foto de celular.
- Fotos com texto: cada foto passa por leitura de texto (OCR, tesseract). Sai do site a foto com telefone, e-mail,
  nome do dono, palavras de contato (contato, WhatsApp, tel., e-mail, corretor...) ou com muito texto (25 palavras
  ou mais: panfleto/banner). Fica registrada em `fotosExcluidas` e a atualização diária não traz de volta.
  Para tirar uma foto à mão: `node ferramentas/importar_proprietario.js --excluir-foto=12:pd-18819676-01.jpg --motivo="..."`.
  O importador da Hostinger apaga do servidor as fotos pd-* que saíram do site.
- Todas as fotos, título, descrição e características do anúncio.

## Quais anúncios entram

Apartamento, cobertura, casa, flat, área privativa, lote e chácara à venda, com preço, área, bairro, pelo menos
5 fotos e descrição com 80 caracteres ou mais depois da limpeza. Comercial fica de fora. O que não serve fica
registrado como "pulado" em `data/importados.json`, com o motivo.

## Atualização

Todo dia, o imóvel importado há mais tempo sem conferência é aberto no portal: preço, condomínio, IPTU, título,
descrição e fotos são atualizados. Se o anúncio sair do ar em 2 conferências seguidas, o imóvel sai do site.

## À mão

    node ferramentas/importar_proprietario.js --simular        # mostra o que faria, sem gravar
    node ferramentas/importar_proprietario.js --pular=<id> --motivo="..."   # nunca usar este anúncio
    bash ferramentas/cadastro_diario.sh                          # o mesmo que o GitHub faz

Arquivos: `ferramentas/importar_proprietario.js` (rede e registro), `ferramentas/proprietario_regras.js`
(limpeza do texto e montagem do cadastro), `ferramentas/cadastro_diario.sh` (conferência, publicação e
conferência no ar), `.github/workflows/cadastro-diario.yml`.
