"""Gera as imagens leves de public/ a partir dos .png originais das cartas.

Uso: python3 ferramentas/converter-cartas.py <pasta com as subpastas originais>
Requer Pillow. Só é preciso rodar de novo quando a arte das cartas mudar.
"""
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ORIGEM = Path(sys.argv[1])
PUBLICO = Path(__file__).resolve().parent.parent / 'public'
LARGURA = 600
MARGEM_VERSO = 17  # os versos têm uma borda branca embutida

NIVEL_MECHA = {
    'barricad': 1, 'vanguard': 2, 'echo-runner': 3, 'helion': 4, 'tempest': 5,
    'nexus': 6, 'thunderstrike': 7, 'aegis': 8, 'havoc': 9, 'titan': 10,
}
COR = {'verm': 'vermelho', 'amar': 'amarelo', 'azul': 'azul', 'verd': 'verde', 'rox': 'roxo'}
VERSO = {'credito': 'recurso', 'poder-de-fogo': 'fogo'}

# Ícone de arma: carta de onde sai o recorte e posição horizontal dele.
ICONES = {
    'municao': ('vanguard', 258), 'labareda': ('nexus', 140), 'explosao': ('barricad', 258),
    'impacto': ('barricad', 140), 'meteoro': ('echo-runner', 140), 'misseis': ('echo-runner', 258),
    'metralhadora': ('helion', 140), 'lanca': ('nexus', 258), 'canhao': ('Xara', None),
}


def simples(texto):
    sem_acento = unicodedata.normalize('NFKD', texto).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', sem_acento.lower()).strip('-')


def nome_web(arquivo):
    nome = simples(arquivo.stem)
    pasta = simples(arquivo.parent.name).split('-')[0]
    if nome.startswith('copia-de'):
        return None  # duplicatas exatas
    if nome.startswith('verso-'):
        tipo = nome.removeprefix('verso-')
        return f'verso-{VERSO.get(tipo, tipo)}'
    if pasta == 'conquistas':
        return f'conquista-{nome}'
    if pasta == 'mechas':
        return f"mecha-{NIVEL_MECHA[nome.removeprefix('modelo-novo-')]}"
    if pasta == 'pilotos':
        return f'piloto-{nome}'
    if pasta == 'territorios':
        _, cor, nivel = nome.split('-')
        return f'territorio-{COR[cor]}-{nivel}'
    if nome.startswith('pf'):
        return f'fogo-{nome[2:]}'
    if nome.startswith('credito'):
        return f'recurso-{nome[7:]}'
    return nome


def converter(arquivo):
    nome = nome_web(arquivo)
    if nome is None:
        return
    imagem = Image.open(arquivo).convert('RGB')
    if nome.startswith('verso-'):
        m = MARGEM_VERSO
        imagem = imagem.crop((m, m, imagem.width - m, imagem.height - m))
    altura = round(LARGURA * 1200 / 869)
    imagem.resize((LARGURA, altura), Image.LANCZOS).save(PUBLICO / 'cartas' / f'{nome}.webp', quality=76)


def recortar_icone(nome, carta, x):
    arquivo = next(a for a in ORIGEM.rglob('*.png') if carta in a.name)
    esquerda = 349 + x + 6 if x is not None else 614
    recorte = Image.open(arquivo).convert('L').crop((esquerda, 43, esquerda + 84, 122))
    recorte.point(lambda v: 0 if v < 75 else 255).save(PUBLICO / 'icones' / f'{nome}.png')


with ThreadPoolExecutor() as fila:
    list(fila.map(converter, ORIGEM.rglob('*.png')))
for icone, (carta, posicao) in ICONES.items():
    recortar_icone(icone, carta, posicao)
