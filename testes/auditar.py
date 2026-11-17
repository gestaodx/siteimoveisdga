"""Auditoria estática do pacote da Hostinger."""
import os, re, json, sys, html
from urllib.parse import urlparse, unquote
from xml.dom import minidom

R = sys.argv[1] if len(sys.argv) > 1 else '/tmp/auditoria/public_html'
DADOS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'imoveis.json'), encoding='utf-8'))
paginas = sorted(os.path.relpath(os.path.join(d, f), R) for d, _, fs in os.walk(R) for f in fs if f.endswith('.html') and not d.startswith(R + '/admin'))
achados = []; ok = []
def ach(sev, msg): achados.append((sev, msg))

ids = {}
titulos = {}
externos = set()
for p in paginas:
    s = open(os.path.join(R, p), encoding='utf-8').read()
    ids[p] = set(re.findall(r'\sid="([^"]+)"', s))
    t = re.search(r'<title>([^<]*)</title>', s); t = html.unescape(t.group(1)) if t else ''
    titulos.setdefault(t, []).append(p)
    if not t: ach('ERRO', f'{p}: sem <title>')
    d = re.search(r'<meta name="description" content="([^"]*)"', s)
    if not d or len(d.group(1)) < 50: ach('AVISO', f'{p}: meta description curta ou ausente')
    elif len(html.unescape(d.group(1))) > 170: ach('INFO', f'{p}: description com {len(html.unescape(d.group(1)))} caracteres (o Google corta perto de 155-160)')
    if 'lang="pt-BR"' not in s: ach('ERRO', f'{p}: sem lang pt-BR')
    if 'name="viewport"' not in s: ach('ERRO', f'{p}: sem viewport')
    if not re.search(r'<link rel="canonical" href="https://[^"]+"', s): ach('ERRO', f'{p}: sem canonical')
    for prop in ['og:title', 'og:description', 'og:image', 'og:url']:
        if f'property="{prop}"' not in s: ach('AVISO', f'{p}: sem {prop}')
    h1 = len(re.findall(r'<h1[\s>]', s))
    if h1 != 1: ach('AVISO', f'{p}: {h1} títulos h1')
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try: json.loads(m.group(1))
        except Exception as e: ach('ERRO', f'{p}: JSON-LD inválido ({e})')
    for m in re.finditer(r'<img\b[^>]*>', s):
        if ' alt=' not in m.group(0): ach('ERRO', f'{p}: imagem sem alt: {m.group(0)[:80]}')
    # o nome antigo ("DGA Imóveis BH") só pode aparecer como nome alternativo nos dados estruturados, para quem busca pelo nome antigo
    visivel = re.sub(r'"alternateName":\[[^\]]*\]', '', s)
    for txt in ['undefined', 'NaN', '>null<', 'TODO', 'lorem', 'Imóveis BH', 'IMÓVEIS BH', '[object']:
        if txt in visivel: ach('ERRO', f'{p}: contém "{txt}"')
    # links internos
    for m in re.finditer(r'(?:href|src)="([^"]+)"', s):
        u = html.unescape(m.group(1))
        if u.startswith(('http://', 'https://')):
            externos.add(urlparse(u).netloc); continue
        if u.startswith(('mailto:', 'tel:', 'data:', 'javascript:')) or u.startswith('#'):
            if u.startswith('#') and len(u) > 1 and u[1:] not in ids[p] and not u.startswith('#i-') and not u.startswith('#az-') and not u.startswith('#marca'):
                ach('AVISO', f'{p}: âncora {u} sem destino')
            continue
        base = '/' if u.startswith('/') else os.path.dirname(p)
        alvo = os.path.normpath(os.path.join(R, unquote(urlparse(u).path).lstrip('/')) if u.startswith('/') else os.path.join(R, base, unquote(urlparse(u).path)))
        if os.path.isdir(alvo): alvo = os.path.join(alvo, 'index.html')
        caminho_ok = os.path.exists(alvo) or os.path.exists(alvo + '.html') or '/admin/imovel/mini/' in alvo or alvo.endswith('img/logo-topo.png')
        if not caminho_ok: ach('ERRO', f'{p}: link quebrado {u}')
for t, ps in titulos.items():
    if len(ps) > 1: ach('AVISO', f'título repetido em {ps}: {t}')

# âncoras entre páginas (ex.: dicionario.html#letra-A)
for p in paginas:
    s = open(os.path.join(R, p), encoding='utf-8').read()
    for m in re.finditer(r'href="([^"#]+\.html)#([^"]+)"', s):
        alvo = os.path.normpath(os.path.join(os.path.dirname(p), m.group(1)))
        tabs = {'fale-conosco', 'ligamos-para-voce'}
        if alvo in ids and m.group(2) not in ids[alvo] and m.group(2) not in tabs:
            ach('AVISO', f'{p}: âncora {m.group(1)}#{m.group(2)} sem destino')

# sitemap
try:
    sm = minidom.parse(os.path.join(R, 'sitemap.xml'))
    locs = [n.firstChild.data for n in sm.getElementsByTagName('loc')]
    for u in locs:
        path = urlparse(u).path.lstrip('/')
        f = os.path.join(R, path) if path else os.path.join(R, 'index.html')
        if not (os.path.exists(f) or os.path.exists(f + '.html')): ach('ERRO', f'sitemap aponta para página inexistente: {u}')
    ok.append(f'sitemap.xml válido com {len(locs)} endereços')
except Exception as e:
    ach('ERRO', f'sitemap.xml inválido: {e}')

# dados dos imóveis x páginas
dados_js = open(os.path.join(R, 'assets/js/dados.js'), encoding='utf-8').read()
D = json.loads(dados_js[dados_js.index('window.DGA=') + 11: dados_js.rstrip().rstrip(';').__len__()])
if len(D['imoveis']) != len(DADOS): ach('ERRO', 'quantidade de imóveis em dados.js difere de imoveis.json')
for im in DADOS:
    idd = im.get('id') or str(int(im['codigo']))
    f = os.path.join(R, idd, 'imoveis', im['slug'] + '.html')
    if not os.path.exists(f): ach('ERRO', f'página do imóvel {im["codigo"]} não existe'); continue
    s = html.unescape(open(f, encoding='utf-8').read())
    preco = 'R$ ' + f"{im['precoVenda'] or im['precoLocacao']:,}".replace(',', '.')
    for esperado in [preco, 'Cód. ' + im['codigo'], im['titulo']] + [d_ for d_ in im['descricao']]:
        if esperado not in s: ach('ERRO', f'imóvel {im["codigo"]}: falta "{esperado[:60]}" na página')
    n_fotos = len(json.loads(re.search(r"data-fotos='([^']+)'", s).group(1)))
    if n_fotos != len(im['fotos']): ach('ERRO', f'imóvel {im["codigo"]}: {n_fotos} fotos na galeria, {len(im["fotos"])} no cadastro')
ok.append(f'{len(DADOS)} imóveis conferidos contra o cadastro (preço, código, título, descrição, fotos)')
ok.append(f'{len(paginas)} páginas auditadas')

print('\n'.join('OK   ' + o for o in ok))
for sev in ['ERRO', 'AVISO', 'INFO']:
    for a in [a for a in achados if a[0] == sev]: print(f'{sev:5} {a[1]}')
print('\nDomínios externos referenciados:', ', '.join(sorted(externos)))
print(f"\nResumo: {sum(1 for a in achados if a[0]=='ERRO')} erros, {sum(1 for a in achados if a[0]=='AVISO')} avisos, {sum(1 for a in achados if a[0]=='INFO')} informativos")
