#!/usr/bin/env python3
"""
DGA Imóveis — melhora a nitidez das fotos e da logomarca.

O que faz:
  1. Baixa cada foto listada em data/imoveis.json (tenta primeiro versões maiores que a miniatura).
     Ou usa uma pasta local com os arquivos originais (opção --origem).
  2. Amplia com reamostragem Lanczos em etapas (ou com IA Real-ESRGAN, se instalada),
     aplica máscara de nitidez (unsharp mask), corrige levemente contraste e cor.
  3. Salva em src/assets/img/imoveis/<nome>.webp e a logo em src/assets/img/logo-hd.png.
Depois rode:  node build.js   (o gerador passa a usar as versões tratadas automaticamente).

Uso:
  pip install pillow
  python3 ferramentas/melhorar_imagens.py                 # baixa do site atual
  python3 ferramentas/melhorar_imagens.py --origem ./fotos-originais   # usa arquivos locais
  python3 ferramentas/melhorar_imagens.py --esrgan /caminho/realesrgan-ncnn-vulkan  # IA (opcional)
  python3 ferramentas/melhorar_imagens.py --largura 1920 --forca
"""
import argparse, io, json, os, shutil, subprocess, sys, tempfile, urllib.request
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESTINO = os.path.join(RAIZ, 'src', 'assets', 'img', 'imoveis')
UA = {'User-Agent': 'Mozilla/5.0 (DGA site builder)'}


def baixar(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            if r.status != 200: return None
            dados = r.read()
        img = Image.open(io.BytesIO(dados)); img.load()
        return img
    except Exception:
        return None


def melhor_fonte(nome, base, origem):
    """Retorna a maior versão disponível da foto."""
    if origem:
        for raiz, _, arqs in os.walk(origem):
            if nome in arqs:
                img = Image.open(os.path.join(raiz, nome)); img.load(); return img, 'local'
        return None, None
    candidatos = [base + nome]
    for pasta in ('', 'big/', 'grande/', 'original/', 'fotos/', 'g/'):
        candidatos.append(base.replace('/mini/', '/' + pasta) + nome)
    melhor, de = None, None
    for url in dict.fromkeys(candidatos):
        img = baixar(url)
        if img and (melhor is None or img.width * img.height > melhor.width * melhor.height):
            melhor, de = img, url
    return melhor, de


def ampliar_lanczos(img, largura):
    """Amplia em etapas de até 1,5x (menos artefatos que um salto único)."""
    while img.width < largura:
        w = min(largura, int(img.width * 1.5))
        h = round(img.height * w / img.width)
        img = img.resize((w, h), Image.LANCZOS)
    return img


def ampliar_esrgan(img, binario):
    with tempfile.TemporaryDirectory() as t:
        a, b = os.path.join(t, 'in.png'), os.path.join(t, 'out.png')
        img.save(a)
        subprocess.run([binario, '-i', a, '-o', b, '-s', '4', '-n', 'realesrgan-x4plus'], check=True, capture_output=True)
        out = Image.open(b); out.load(); return out.convert(img.mode)


def tratar(img, largura, esrgan=None, logo=False):
    img = ImageOps.exif_transpose(img)
    tem_alfa = img.mode in ('RGBA', 'LA', 'P')
    img = img.convert('RGBA' if tem_alfa else 'RGB')
    alvo = min(largura, img.width * (3 if logo else 4))
    if img.width < alvo:
        if esrgan:
            try:
                img = ampliar_esrgan(img, esrgan)
                if img.width > alvo:
                    img = img.resize((alvo, round(img.height * alvo / img.width)), Image.LANCZOS)
            except Exception as e:
                print('   Real-ESRGAN falhou, usando Lanczos:', e)
        if img.width < alvo:
            # nitidez em dois estágios: leve na metade do caminho, mais forte no tamanho final
            img = ampliar_lanczos(img, min(alvo, img.width * 2))
            img = img.filter(ImageFilter.UnsharpMask(radius=1.0, percent=60 if logo else 80, threshold=2))
            if img.width < alvo:
                img = ampliar_lanczos(img, alvo)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.2 if logo else 2.0, percent=90 if logo else 140, threshold=2))
    if not logo:
        img = ImageEnhance.Contrast(img).enhance(1.04)
        img = ImageEnhance.Color(img).enhance(1.05)
    return img


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--origem', help='pasta com as fotos originais (em vez de baixar)')
    ap.add_argument('--largura', type=int, default=1600, help='largura final das fotos (padrão 1600)')
    ap.add_argument('--esrgan', help='caminho do realesrgan-ncnn-vulkan (ampliação por IA, opcional)')
    ap.add_argument('--forca', action='store_true', help='refaz mesmo se a versão tratada já existir')
    a = ap.parse_args()
    if a.esrgan is None and shutil.which('realesrgan-ncnn-vulkan'):
        a.esrgan = shutil.which('realesrgan-ncnn-vulkan')

    site = json.load(open(os.path.join(RAIZ, 'data', 'site.json'), encoding='utf-8'))
    imoveis = json.load(open(os.path.join(RAIZ, 'data', 'imoveis.json'), encoding='utf-8'))
    os.makedirs(DESTINO, exist_ok=True)
    ok = falha = 0
    for im in imoveis:
        print(f"Imóvel {im['codigo']} — {im['titulo']}")
        for nome in im['fotos']:
            saida = os.path.join(DESTINO, os.path.splitext(nome)[0] + '.webp')
            if os.path.exists(saida) and not a.forca:
                print('   já tratada:', nome); ok += 1; continue
            img, de = melhor_fonte(nome, site['fotosBase'], a.origem)
            if img is None:
                print('   NÃO ENCONTRADA:', nome); falha += 1; continue
            antes = f'{img.width}x{img.height}'
            out = tratar(img, a.largura, a.esrgan)
            out.save(saida, 'WEBP', quality=86, method=6)
            print(f'   {nome}: {antes} -> {out.width}x{out.height}  ({de})'); ok += 1

    # logomarca
    logo_saida = os.path.join(RAIZ, 'src', 'assets', 'img', 'logo-hd.png')
    if not os.path.exists(logo_saida) or a.forca:
        logo = None
        if a.origem and os.path.exists(os.path.join(a.origem, 'logo-topo.png')):
            logo = Image.open(os.path.join(a.origem, 'logo-topo.png')); logo.load()
        if logo is None:
            logo = baixar(site['logo'])
        if logo:
            out = tratar(logo, max(logo.width * 3, 600), a.esrgan, logo=True)
            out.save(logo_saida, optimize=True)
            print(f'Logomarca: {logo.width}x{logo.height} -> {out.width}x{out.height}')
        else:
            print('Logomarca não encontrada.')

    print(f'\nConcluído: {ok} fotos prontas, {falha} não encontradas.')
    print('Agora rode:  node build.js')


if __name__ == '__main__':
    main()
