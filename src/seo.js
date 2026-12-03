'use strict';
/*
 * Regras de SEO e GEO da DGA Imóveis (usadas pelo build.js e pelo ferramentas/seo_diario.js).
 *
 * Tudo aqui sai dos dados do imóvel: título e descrição da página, resumo em texto corrido,
 * perguntas frequentes e dados estruturados (schema.org). Nada é inventado: quando o anúncio
 * não informa algo, a resposta diz que não informa.
 *
 * "casa(filtro, imovel)" diz se um imóvel entra numa página de busca de data/seo.json.
 */
module.exports = function criaSEO({ S, SEO, DOMINIO }) {
  const brl = (n) => 'R$ ' + Math.round(n).toLocaleString('pt-BR');
  const m2 = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' m²';
  const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const lista = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const dataBR = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
  const ID_AG = DOMINIO + '/#imobiliaria';

  const ARTIGO = { Apartamento: 'o', Casa: 'a', Cobertura: 'a', 'Chácara': 'a', Lote: 'o', Terreno: 'o', Fazenda: 'a', 'Sítio': 'o', Loja: 'a', Sala: 'a', 'Galpão': 'o' };
  function nome(im) {
    if (im.tipo === 'Apartamento' && /privativa|garden/i.test(im.subtipo || '')) return 'Apartamento com área privativa';
    if (im.tipo === 'Área') return /lote/i.test(im.subtipo || '') ? 'Lote' : 'Terreno';
    return im.tipo;
  }
  const art = (im) => ARTIGO[nome(im).split(' ')[0]] || 'o';
  const venda = (im) => im.transacoes.includes('venda');
  // imóvel vendido (pedido do cliente em 25/11/2026): continua no site, com a faixa "Imóvel Vendido", sem se apresentar como disponível
  const trans = (im) => (im.vendido ? (art(im) === 'a' ? 'vendida' : 'vendido') : venda(im) ? 'à venda' : 'para alugar');
  const preco = (im) => (venda(im) ? im.precoVenda : im.precoLocacao);
  const prep = (b) => (SEO.preposicoes && SEO.preposicoes[b]) || 'no bairro';
  function onde(im, curto) {
    const cid = curto && im.cidade === 'Belo Horizonte' ? 'BH' : im.cidade;
    return im.bairro ? `${prep(im.bairro)} ${im.bairro}, ${cid}` : `em ${cid}`;
  }
  const atualizado = (im) => im.atualizado || (im.fonte && im.fonte.importadoEm) || im.cadastro;

  function specs(im, comArea) {
    const o = [];
    if (im.quartos) o.push(pl(im.quartos, 'quarto', 'quartos') + (im.suites ? ` (${pl(im.suites, 'suíte', 'suítes')})` : ''));
    if (im.banheiros) o.push(pl(im.banheiros, 'banheiro', 'banheiros'));
    if (im.vagas) o.push(pl(im.vagas, 'vaga', 'vagas') + (comArea && im.vagasCobertas ? ' de garagem' : ''));
    if (im.areaPrincipal) o.push(m2(im.areaPrincipal) + (comArea ? ' de área' : ''));
    return o;
  }

  /* ---------- página do imóvel ---------- */
  function titulo(im) {
    if (im.seo && im.seo.titulo) return im.seo.titulo;
    const n = nome(im);
    const q = im.quartos ? `${/ com /.test(n) ? ' e' : ' com'} ${pl(im.quartos, 'quarto', 'quartos')}` : im.areaPrincipal ? ` de ${m2(im.areaPrincipal)}` : '';
    // nome mais curto quando o título passa do tamanho que o Google mostra (em BH, "área privativa" é o termo buscado)
    const c = /privativa/i.test(n) ? 'Área privativa' : n, qc = im.quartos ? ` com ${pl(im.quartos, 'quarto', 'quartos')}` : q;
    const ops = [`${n}${q} ${trans(im)} ${onde(im)} | ${S.nome}`, `${n}${q} ${trans(im)} ${onde(im, true)} | ${S.nome}`, `${n}${q} ${trans(im)} ${onde(im, true)} | DGA`,
      `${c}${qc} ${trans(im)} ${onde(im, true)} | ${S.nome}`, `${c}${qc} ${trans(im)} ${onde(im, true)} | DGA`];
    return ops.find((t) => t.length <= 66) || ops[4];
  }
  const tituloCurto = (im) => titulo(im).replace(/ \| .*$/, '');

  function descricao(im) {
    if (im.seo && im.seo.descricao) return im.seo.descricao;
    const p = im.vendido ? 0 : preco(im), n = nome(im), curto = /privativa/i.test(n) ? 'Área privativa' : n;
    const base = (x) => `${x} ${trans(im)} ${onde(im, true)}${p ? ' por ' + brl(p) + (venda(im) ? '' : ' por mês') : ''}: ${specs(im).join(', ')}.`;
    const extras = [];
    if (!im.vendido) {
      if (venda(im) && im.transacoes.includes('locacao') && im.precoLocacao) extras.push(`Aluguel: ${brl(im.precoLocacao)}.`);
      if (im.aceitaFinanciamento) extras.push('Aceita financiamento.');
      if (im.estudaPermuta) extras.push('Estuda permuta.');
    }
    const nf = im.fotos.length;
    const finais = im.vendido ? [`Imóvel vendido. Fale com a ${S.nome} para encontrar um parecido. Cód. ${im.codigo}.`, `Imóvel vendido. Cód. ${im.codigo}.`] : [`${nf ? 'Veja ' + pl(nf, 'foto', 'fotos') + ' e agende' : 'Agende'} a visita. Cód. ${im.codigo}.`, `${nf ? pl(nf, 'foto', 'fotos') + '. ' : ''}Cód. ${im.codigo}.`, `Cód. ${im.codigo}.`];
    // tenta do texto mais completo ao mais enxuto, até caber no que o Google mostra (cerca de 158 caracteres)
    const tentativas = [];
    [n, curto].forEach((x) => { for (let k = extras.length; k >= 0; k--) finais.forEach((f) => tentativas.push([base(x)].concat(extras.slice(0, k), f).join(' '))); });
    return tentativas.find((t) => t.length <= 158) || tentativas[tentativas.length - 1];
  }

  // resumo em texto corrido: a mesma informação da ficha, numa forma fácil de citar
  function resumo(im) {
    const p = im.vendido ? 0 : preco(im);
    let s = `${nome(im)} ${trans(im)} ${onde(im)} (MG)${p ? `, por ${brl(p)}${venda(im) ? '' : ' por mês'}` : ''}.`;
    const sp = specs(im, true);
    if (sp.length) s += ` Tem ${lista(sp)}${im.areaTerreno && im.areaTerreno !== im.areaPrincipal ? `, em terreno de ${m2(im.areaTerreno)}` : ''}.`;
    const ex = [];
    if (im.condominio) ex.push(`condomínio de ${brl(im.condominio)} por mês`);
    if (im.iptu) ex.push(`IPTU de ${brl(im.iptu)}`);
    if (ex.length) s += ` ${cap(lista(ex))}.`;
    if (venda(im) && im.transacoes.includes('locacao') && im.precoLocacao) s += ` Também pode ser alugado por ${brl(im.precoLocacao)} por mês.`;
    return s + ` Código ${im.codigo}, anunciado pela ${S.nome} (CRECI ${S.creci}).`;
  }

  // frase curta com as características do imóvel, para listas que buscadores e IAs citam
  // ex.: "apartamento de 3 quartos (1 suíte) no Arpoador, Contagem, 59 m², 1 vaga, por R$ 298.000 (cód. 6)"
  function frase(im, alugar) {
    const p = alugar ? im.precoLocacao : (im.precoVenda || im.precoLocacao);
    let t = nome(im).toLowerCase().replace(/^apartamento com área privativa/, 'área privativa');
    if (im.quartos) t += ` de ${pl(im.quartos, 'quarto', 'quartos')}${im.suites ? ` (${pl(im.suites, 'suíte', 'suítes')})` : ''}`;
    t += ` ${onde(im, true)}`;
    if (im.areaPrincipal) t += `, ${m2(im.areaPrincipal)}`;
    if (im.vagas) t += `, ${pl(im.vagas, 'vaga', 'vagas')}`;
    if (p) t += `, por ${brl(p)}${alugar || !im.precoVenda ? ' por mês' : ''}`;
    if (!alugar && im.aceitaFinanciamento) t += ', aceita financiamento';
    // espaço fixo para "59 m²" e "R$ 298.000" não quebrarem de linha
    return `${t} (cód. ${im.codigo})`.replace(/ m²/g, '\u00a0m²').replace(/R\$ /g, 'R$\u00a0');
  }
  // lista as frases; com "max", mostra só os primeiros e diz quantos faltam
  const listaFrases = (ims, alugar, max) => {
    const f = ims.slice(0, max || ims.length).map((im) => frase(im, alugar)), resto = ims.length - f.length;
    if (resto > 0) return `${f.join('; ')}; e mais ${pl(resto, 'opção', 'opções')}`;
    return f.length < 2 ? f.join('') : `${f.slice(0, -1).join('; ')}; e ${f[f.length - 1]}`;
  };

  function faq(im) {
    const p = preco(im), a = art(im) === 'a', N = nome(im).toLowerCase(), q = [];
    const dO = a ? 'da' : 'do', este = a ? 'esta' : 'este', oA = a ? 'a' : 'o';
    if (im.vendido) q.push({ p: `${cap(este)} ${N} ainda está disponível?`, r: `Não. ${cap(este)} ${N} já foi vendid${oA}. Fale com a ${S.nome} pelo WhatsApp ${S.whatsappExibicao} para encontrar um imóvel parecido.` });
    else if (p) {
      let r = venda(im) ? `O valor de venda é ${brl(p)}.` : `O aluguel é de ${brl(p)} por mês.`;
      if (im.condominio) r += ` O condomínio é de ${brl(im.condominio)} por mês.`;
      if (im.iptu) r += ` O IPTU informado é de ${brl(im.iptu)}.`;
      if (venda(im) && im.transacoes.includes('locacao') && im.precoLocacao) r += ` Para alugar, o valor é ${brl(im.precoLocacao)} por mês.`;
      q.push({ p: `Qual é o preço ${dO} ${N} ${onde(im)}?`, r });
    }
    const sp = specs(im, true);
    if (im.quartos) q.push({ p: `Quantos quartos e vagas tem ${este} ${N}?`, r: `Tem ${lista(sp)}${im.areaTerreno && im.areaTerreno !== im.areaPrincipal ? `, em terreno de ${m2(im.areaTerreno)}` : ''}.${im.andar ? ` Fica no ${im.andar} andar.` : ''}` });
    else if (im.areaPrincipal) q.push({ p: `Qual é o tamanho ${dO} ${N}?`, r: `Tem ${m2(im.areaPrincipal)} de área.` });
    const fgts = /fgts/i.test([].concat(im.extras || [], im.descricao || []).join(' '));
    if (venda(im) && !im.vendido) q.push({ p: `${cap(oA)} ${N} aceita financiamento?`, r: im.aceitaFinanciamento
      ? `Sim. O anúncio informa que aceita financiamento bancário${fgts ? ' e FGTS' : ''}. Você pode simular as parcelas nesta página.`
      : `O anúncio não informa. Consulte a ${S.nome} pelo WhatsApp ${S.whatsappExibicao} para confirmar as formas de pagamento.` });
    if (im.estudaPermuta && !im.vendido) q.push({ p: 'Aceita permuta?', r: 'Sim. O proprietário estuda permuta, ou seja, pode aceitar outro imóvel como parte do pagamento.' });
    q.push({ p: `Onde fica ${oA} ${N}?`, r: `Fica ${im.bairro ? `${prep(im.bairro)} ${im.bairro}, em ${im.cidade}` : `em ${im.cidade}`} (MG)${im.regiao && im.regiao !== im.bairro ? `, na região ${im.regiao}` : ''}.${im.endereco ? ` Endereço: ${im.endereco}.` : ''}${im.referencia ? ` Referência: ${im.referencia}.` : ''}` });
    if (!im.vendido) q.push({ p: 'Como agendar uma visita?', r: `Fale com a ${S.nome} pelo WhatsApp ${S.whatsappExibicao} ou use o botão "Agendar visita" desta página e informe o código ${im.codigo}.` });
    return q;
  }

  /* ---------- dados estruturados ---------- */
  const ldFaq = (qs) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs.map((x) => ({ '@type': 'Question', name: x.p, acceptedAnswer: { '@type': 'Answer', text: x.r } })) });
  const ldTrilha = (itens) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: itens.map(([n, u], k) => ({ '@type': 'ListItem', position: k + 1, name: n, item: u || undefined })) });

  function ldImobiliaria() {
    return { '@context': 'https://schema.org', '@type': 'RealEstateAgent', '@id': ID_AG, name: S.nome, alternateName: SEO.nomesAlternativos, url: DOMINIO + '/',
      logo: `${DOMINIO}/assets/img/icone-192.png`, image: `${DOMINIO}/assets/img/og-dga.png`, slogan: S.slogan, description: SEO.descricaoMarca,
      telephone: S.telefoneLink, areaServed: SEO.areaAtendida,
      identifier: { '@type': 'PropertyValue', name: 'CRECI', value: S.creci },
      contactPoint: { '@type': 'ContactPoint', telephone: S.telefoneLink, contactType: 'sales', availableLanguage: 'Portuguese', areaServed: 'BR' },
      address: { '@type': 'PostalAddress', streetAddress: `${S.endereco.logradouro}, ${S.endereco.bairro}`, addressLocality: S.endereco.cidade, addressRegion: S.endereco.uf, postalCode: S.endereco.cep || undefined, addressCountry: 'BR' },
      // perfis oficiais (Perfil da Empresa no Google: Maps e painel da busca pelo kgmid; Instagram @dgacomimoveis): ajudam buscadores e IAs a reconhecer que são a mesma empresa
      hasMap: (S.perfis && S.perfis.google) || undefined,
      sameAs: S.perfis ? ['google', 'googleBusca', 'instagram', 'facebook'].map((k) => S.perfis[k]).filter(Boolean) : undefined };
  }

  function ldImovel(im, fotos) {
    const p = preco(im);
    const tipo = im.tipo === 'Apartamento' || im.tipo === 'Cobertura' ? 'Apartment' : im.tipo === 'Casa' || im.tipo === 'Chácara' ? 'SingleFamilyResidence' : 'Place';
    const moradia = tipo !== 'Place';
    const cep = (String(im.endereco || '').match(/\b\d{5}-?\d{3}\b/) || [])[0];
    const itens = [].concat(...Object.values(im.caracteristicas || {})).slice(0, 14);
    return { '@context': 'https://schema.org', '@type': 'RealEstateListing', '@id': im.urlOriginal + '#anuncio', name: tituloCurto(im), description: resumo(im), url: im.urlOriginal,
      datePosted: im.cadastro, dateModified: atualizado(im), inLanguage: 'pt-BR', image: fotos.length ? fotos : undefined, provider: { '@id': ID_AG },
      offers: p ? { '@type': 'Offer', price: p, priceCurrency: 'BRL', availability: im.vendido ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', url: im.urlOriginal, seller: { '@id': ID_AG },
        businessFunction: venda(im) ? 'http://purl.org/goodrelations/v1#Sell' : 'http://purl.org/goodrelations/v1#LeaseOut' } : undefined,
      about: { '@type': tipo, name: `${nome(im)} ${onde(im)}`,
        numberOfBedrooms: moradia && im.quartos ? im.quartos : undefined, numberOfBathroomsTotal: moradia && im.banheiros ? im.banheiros : undefined,
        floorSize: im.areaPrincipal ? { '@type': 'QuantitativeValue', value: im.areaPrincipal, unitCode: 'MTK' } : undefined,
        amenityFeature: itens.length ? itens.map((n) => ({ '@type': 'LocationFeatureSpecification', name: n, value: true })) : undefined,
        address: { '@type': 'PostalAddress', streetAddress: String(im.endereco || '').replace(/,?\s*CEP.*$/i, '') || undefined, postalCode: cep, addressLocality: im.cidade, addressRegion: im.uf, addressCountry: 'BR' } } };
  }

  /* ---------- páginas de busca (data/seo.json → "paginas") ---------- */
  function palheiro(im) {
    return semAcento([im.subtipo, im.titulo].concat(im.extras || [], ...Object.values(im.caracteristicas || {}), im.descricao || []).join(' | '));
  }
  function casa(f, im) {
    const t = f.transacao || 'venda';
    if (!im.transacoes.includes(t)) return false;
    const p = t === 'venda' ? im.precoVenda : im.precoLocacao;
    if (f.tipos && !f.tipos.includes(im.tipo)) return false;
    if (f.cidades && !f.cidades.includes(im.cidade)) return false;
    if (f.bairro && im.bairro !== f.bairro) return false;
    if (f.regiao && im.regiao !== f.regiao) return false;
    if (f.quartos && im.quartos !== f.quartos) return false;
    if (f.quartosMin && !(im.quartos >= f.quartosMin)) return false;
    if (f.precoMax && !(p && p <= f.precoMax)) return false;
    if (f.precoMin && !(p && p >= f.precoMin)) return false;
    if (f.financiamento && !im.aceitaFinanciamento) return false;
    if (f.suite && !(im.suites >= 1)) return false;
    if (f.vagasMin && !(im.vagas >= f.vagasMin)) return false;
    if (f.termo && !new RegExp(f.termo).test(palheiro(im))) return false;
    return true;
  }
  function numeros(e, ims) {
    const t = (e.filtro && e.filtro.transacao) || 'venda';
    const ps = ims.map((im) => (t === 'venda' ? im.precoVenda : im.precoLocacao)).filter(Boolean).sort((a, b) => a - b);
    const qs = ims.map((im) => im.quartos).filter(Boolean).sort((a, b) => a - b);
    const sufixo = t === 'venda' ? '' : ' por mês';
    return { n: ims.length, opcoes: pl(ims.length, 'opção', 'opções'),
      faixa: !ps.length ? 'com valores sob consulta' : ps[0] === ps[ps.length - 1] ? `por ${brl(ps[0])}${sufixo}` : `de ${brl(ps[0])} a ${brl(ps[ps.length - 1])}${sufixo}`,
      quartos: !qs.length ? '' : qs[0] === qs[qs.length - 1] ? `com ${pl(qs[0], 'quarto', 'quartos')}` : `com ${qs[0]} a ${qs[qs.length - 1]} quartos`,
      bairros: [...new Set(ims.map((im) => (im.bairro ? `${im.bairro} (${im.cidade})` : im.cidade)))],
      atualizado: ims.map(atualizado).concat(e.publicadoEm || []).filter(Boolean).sort().pop() || '' };
  }
  const preenche = (txt, n) => String(txt || '').replace(/\{opcoes\}/g, n.opcoes).replace(/\{faixa\}/g, n.faixa).replace(/\{n\}/g, n.n);
  // título e descrição dentro do que o Google mostra: corta o nome da marca antes de cortar o assunto
  const cabe = (t) => (t.length <= 66 ? t : [t.replace(/ \| DGA Imóveis$/, ' | DGA'), t.replace(/ \| DGA( Imóveis)?$/, '')].find((x) => x.length <= 66) || t.replace(/ \| DGA( Imóveis)?$/, ''));
  function descBusca(e, n) {
    const t = preenche(e.descricao, n);
    if (t.length <= 158) return t;
    return [t.replace(' Veja fotos e ficha completa e agende a visita pelo WhatsApp.', ' Veja fotos e agende a visita.'), t.replace(/ Veja fotos e ficha completa.*$/, '')].find((x) => x.length <= 158) || t;
  }

  return { brl, m2, pl, cap, lista, dataBR, semAcento, nome, art, trans, preco, onde, prep, atualizado, specs, titulo, tituloCurto, descricao, resumo, faq, frase, listaFrases,
    ldFaq, ldTrilha, ldImobiliaria, ldImovel, casa, numeros, preenche, cabe, descBusca, ID_AG };
};
