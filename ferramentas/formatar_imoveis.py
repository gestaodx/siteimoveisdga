"""Grava data/imoveis.json no formato do projeto: listas curtas na mesma linha,
descrições e fotos uma por linha. Uso: python3 ferramentas/formatar_imoveis.py"""
import json
import pathlib

ARQ = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'imoveis.json'
UMA_POR_LINHA = {'descricao', 'fotos', 'fotosOrigem'}
OBJ_EM_BLOCO = {'caracteristicas', 'fonte'}


def j(v):
    return json.dumps(v, ensure_ascii=False)


def inline(v):
    if isinstance(v, dict):
        return '{ ' + ', '.join(f'{j(k)}: {inline(x)}' for k, x in v.items()) + ' }' if v else '{}'
    if isinstance(v, list):
        return '[' + ', '.join(inline(x) for x in v) + ']'
    return j(v)


def campo(k, v):
    if k in UMA_POR_LINHA and isinstance(v, list) and v:
        return f'    {j(k)}: [\n' + ',\n'.join(f'      {j(x)}' for x in v) + '\n    ]'
    if k in OBJ_EM_BLOCO and isinstance(v, dict) and v:
        return f'    {j(k)}: {{\n' + ',\n'.join(f'      {j(a)}: {inline(b)}' for a, b in v.items()) + '\n    }'
    return f'    {j(k)}: {inline(v)}'


def formatar(dados):
    blocos = ['  {\n' + ',\n'.join(campo(k, v) for k, v in im.items()) + '\n  }' for im in dados]
    return '[\n' + ',\n'.join(blocos) + '\n]\n'


if __name__ == '__main__':
    dados = json.loads(ARQ.read_text(encoding='utf-8'))
    ARQ.write_text(formatar(dados), encoding='utf-8')
    print(f'{ARQ.name}: {len(dados)} imóveis gravados')
