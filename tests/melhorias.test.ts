import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { criarMelhorias } from '../src/dados/melhorias';
import { forcaTotal } from '../src/regras/combate';
import type { EfeitoMelhoria, Fogo, Unidade } from '../src/regras/tipos';
import { aplicarDano, forcaUnidade } from '../src/regras/unidades';
import { fogo, mecha, partida, piloto, recurso, unidade, type Partida } from './apoio';

const NADA = { mechas: [], pilotos: [], fogo: [] };
const melhoria = (efeito: EfeitoMelhoria, copia = 0) => criarMelhorias().filter((m) => m.efeito === efeito)[copia]!;
const com = (u: Unidade, ...efeitos: EfeitoMelhoria[]): Unidade =>
  ({ ...u, melhorias: efeitos.map((e, i) => melhoria(e, efeitos.indexOf(e) === i ? 0 : 1)) });

/** Facção 1 (jogador 0) ataca um território da Facção 2, que defende com tudo. */
function duelo(ataque: Unidade[], maoAtaque: Fogo[], defesa: Unidade[], maoDefesa: Fogo[]): Partida {
  const p = partida(2, 'duelo', (G) => {
    Object.assign(G.jogadores['0']!, { base: ataque, fogo: maoAtaque });
    Object.assign(G.jogadores['1']!, { base: defesa, fogo: maoDefesa });
    G.jogadores['1']!.territorios = [{ carta: G.independentes.pop()!, protecao: 0 }];
  });
  p.jogar('1', 'confirmarSelecao', NADA);
  p.jogar('0', 'confirmarSelecao', NADA);
  p.jogar('0', 'receberRecursos');
  p.jogar('0', 'reconhecer', { territorioId: p.G.jogadores['1']!.territorios[0]!.carta.id, dono: '1' });
  p.jogar('0', 'atacar', ataque.map((u) => u.id));
  p.jogar('1', 'defender', defesa.map((u) => u.id));
  return p;
}
// Comandante do ataque maior: a Facção 1 começa, salvo indicação.
const A = () => unidade(mecha(6), piloto(9));
const D = () => unidade(mecha(7), piloto(2));

describe('cartas', () => {
  it('16 cartas, 2 de cada, com imagem', () => {
    const todas = criarMelhorias();
    expect(new Set(todas.map((m) => m.id)).size).toBe(16);
    expect(todas.every((m) => existsSync(`public/cartas/${m.imagem}.webp`))).toBe(true);
  });
});

describe('compra', () => {
  const loja = () => {
    const p = partida(2, 'loja', (G) => {
      G.mercado.melhoria = [melhoria('escudo'), melhoria('pem')];
      G.pilhas.melhoria.deck = [melhoria('cadencia')];
      G.mercado.mecha[0] = mecha(1);
      G.jogadores['0']!.base = [unidade(mecha(5), null), unidade(null, piloto(3))];
      G.jogadores['0']!.recursos = [recurso(3), recurso(6), recurso(9)];
    });
    p.jogar('1', 'confirmarSelecao', NADA);
    p.jogar('0', 'confirmarSelecao', NADA);
    p.jogar('0', 'receberRecursos');
    return p;
  };
  const escudo = melhoria('escudo').id;
  it('cobra o custo e instala no Mecha escolhido', () => {
    const p = loja();
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r3'], [{ id: escudo, unidadeId: 'u-m5' }])).toBe(false);
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r6'], { id: escudo, unidadeId: 'u-p3' })).toBe(false);
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r6'], [{ id: escudo, unidadeId: 'u-m5' }])).toBe(true);
    expect(p.G.jogadores['0']!.base[0]!.melhorias.map((m) => m.efeito)).toEqual(['escudo']);
    expect(p.G.mercado.melhoria).toEqual([null, melhoria('pem')]);
  });
  it('aceita um Mecha comprado na mesma ação', () => {
    const p = loja();
    expect(p.jogar('0', 'comprarNoMercado', { ...NADA, mechas: ['m1'] }, ['r6'], [{ id: escudo, unidadeId: 'u-m1' }])).toBe(true);
    expect(p.G.jogadores['0']!.base.find((u) => u.id === 'u-m1')!.melhorias).toHaveLength(1);
  });
  it('aceita várias Melhorias na mesma ação, cobra a soma e recusa repetição', () => {
    const p = loja();
    const pem = p.G.mercado.melhoria[1]!.id;
    const duas = [{ id: escudo, unidadeId: 'u-m5' }, { id: pem, unidadeId: 'u-m5' }];
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r6'], duas)).toBe(false);
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r3', 'r6'], [duas[0], duas[0]])).toBe(false);
    expect(p.jogar('0', 'comprarNoMercado', NADA, ['r3', 'r6', 'r9'], duas)).toBe(true);
    expect(p.G.jogadores['0']!.base[0]!.melhorias).toHaveLength(2);
    expect(p.G.mercado.melhoria).toEqual([null, null]);
  });
  it('só repõe a vaga na próxima Preparação', () => {
    const p = loja();
    p.jogar('0', 'comprarNoMercado', NADA, ['r6'], [{ id: escudo, unidadeId: 'u-m5' }]);
    p.jogar('0', 'encerrarTurno');
    expect(p.G.mercado.melhoria[0]!.efeito).toBe('cadencia');
  });
});

describe('efeitos', () => {
  it('Blindagem protege só o Mecha: o dobro do Nível leva o Piloto junto, e o Dano não deixa o Mecha valer menos que zero', () => {
    const u = com(unidade(mecha(4), piloto(5)), 'blindagem4');
    expect(aplicarDano(u, fogo(7)).impacto).toBe('dano');
    expect(forcaUnidade(u)).toBe(5);
    const d = aplicarDano(u, fogo(1));
    expect(d.impacto).toBe('mecha-e-piloto-destruidos');
    expect(d.melhorias).toHaveLength(1);
    expect(u.melhorias).toEqual([]);
  });
  it('Armamento pesado libera cartas acima do nível', () => {
    expect(duelo([A()], [fogo(10)], [D()], [fogo(1)]).jogar('0', 'jogarFogo', 'f10', 'u-m7')).toBe(false);
    expect(duelo([com(A(), 'armamento')], [fogo(10)], [D()], [fogo(1)]).jogar('0', 'jogarFogo', 'f10', 'u-m7')).toBe(true);
  });
  it('Escudo defletor barra valor 5 e aceita 6', () => {
    const p = duelo([A()], [fogo(5), fogo(6)], [com(D(), 'escudo')], [fogo(1)]);
    expect(p.jogar('0', 'jogarFogo', 'f5', 'u-m7')).toBe(false);
    expect(p.jogar('0', 'jogarFogo', 'f6', 'u-m7')).toBe(true);
  });
  it('P.E.M. zera só os inimigos de nível 3 ou menor', () => {
    const p = duelo([com(A(), 'pem'), unidade(mecha(2), piloto(1))], [fogo(1), fogo(4)],
      [unidade(mecha(3), piloto(8)), unidade(mecha(4), piloto(2))], [fogo(2)]);
    const c = p.G.combate!;
    expect(forcaTotal(c, 'defesa')).toBe(6 + c.territorio!.nivel);
    expect(forcaTotal(c, 'ataque')).toBe(15 + 3);
  });
  it('Cadência mantém a vez com cartas baixas; encerrar a sequência não é passe', () => {
    const p = duelo([com(A(), 'cadencia')], [fogo(1), fogo(2), fogo(6), fogo(3)], [D()], [fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f1', 'u-m7');
    expect(p.ator).toBe('0');
    expect(p.jogar('0', 'jogarFogo', 'f6', 'u-m7')).toBe(false);
    p.jogar('0', 'jogarFogo', 'f2', 'u-m7');
    p.jogar('0', 'passarFogo');
    expect(p.ator).toBe('1');
    expect(p.G.combate!.passesSeguidos).toBe(0);
  });
  it('sem Cadência a vez passa a cada carta', () => {
    const p = duelo([A()], [fogo(1), fogo(2)], [D()], [fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f1', 'u-m7');
    expect(p.ator).toBe('1');
  });
  it('Alcance dispara antes, mesmo contra Comandante maior, e depois a ordem normal vale', () => {
    const p = duelo([com(unidade(mecha(6), piloto(1)), 'alcance')], [fogo(1), fogo(2)], [D()], [fogo(4)]);
    expect(p.ator).toBe('0');
    p.jogar('0', 'jogarFogo', 'f1', 'u-m7');
    expect(p.G.combate!.previos).toEqual([]);
    expect(p.ator).toBe('1');
  });
  it('Blindagem em Mecha grande: abaixo do dobro do Nível, o Piloto sobrevive', () => {
    const u = com(unidade(mecha(8), piloto(5)), 'blindagem4');
    aplicarDano(u, fogo(9));
    expect(aplicarDano(u, fogo(3)).impacto).toBe('mecha-destruido');
  });
  it('Corpo a corpo: ao destruir um Mecha, recupera na hora 1 carta própria de até 5', () => {
    const p = duelo([com(A(), 'corpo')], [fogo(3), fogo(6), fogo(2)], [D()], [fogo(1), fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    p.jogar('1', 'jogarFogo', 'f1', 'u-m6');
    expect(p.jogar('0', 'recuperarFogo', 'f3')).toBe(false); // nada foi destruído ainda
    p.jogar('0', 'jogarFogo', 'f6', 'u-m7');
    expect(p.ator).toBe('0');
    expect(p.jogar('0', 'jogarFogo', 'f2', 'u-m7')).toBe(false); // primeiro decide a recuperação
    expect(p.jogar('0', 'recuperarFogo', 'f6')).toBe(false); // acima de 5
    expect(p.jogar('0', 'recuperarFogo', 'f3')).toBe(true);
    expect(p.G.jogadores['0']!.fogo.map((f) => f.id).sort()).toEqual(['f2', 'f3']);
    expect(p.ator).toBe('1');
  });
  it('Corpo a corpo: dá para abrir mão da recuperação', () => {
    const p = duelo([com(A(), 'corpo')], [fogo(3), fogo(6), fogo(2)], [D()], [fogo(1), fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    p.jogar('1', 'jogarFogo', 'f1', 'u-m6');
    p.jogar('0', 'jogarFogo', 'f6', 'u-m7');
    expect(p.jogar('0', 'passarFogo')).toBe(true);
    expect(p.G.combate!.passesSeguidos).toBe(0);
    expect(p.ator).toBe('1');
  });
});
