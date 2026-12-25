import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { criarMissoes } from '../src/dados/missoes';
import type { Fogo, Unidade } from '../src/regras/tipos';
import { estrelas, estrelasDosTerritorios } from '../src/regras/vitoria';
import { fogo, mecha, partida, piloto, unidade } from './apoio';

const NADA = { mechas: [], pilotos: [], fogo: [] };
const missao = (nome: string) => criarMissoes().find((m) => m.nome === nome)!;

/** Partida de 3 com a Missão dada ativa e o Acervo formado pelo topo dos decks. */
function campanha(nome: string, base: Unidade[], mao: Fogo[], defesa = 1) {
  const p = partida(3, 'missao', (G) => {
    G.pilhas.missao.deck = [missao(nome), missao('Invasão I')];
    G.pilhas.mecha.deck.unshift(...[1, 2, 3, 4].map((i) => mecha(defesa, `dm${i}`)));
    G.pilhas.piloto.deck.unshift(...[1, 2, 3, 4].map((i) => piloto(defesa, `dp${i}`)));
    G.pilhas.fogo.deck.unshift(...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => fogo(1, `df${i}`)));
    Object.assign(G.jogadores['0']!, { base, fogo: mao });
  });
  for (const id of ['2', '1', '0']) p.jogar(id, 'confirmarSelecao', NADA);
  return p;
}
const passarTurno = (p: ReturnType<typeof campanha>) => {
  const id = p.ator;
  p.jogar(id, 'receberRecursos');
  p.jogar(id, 'investir');
  p.jogar(id, 'escolherInvestimento', p.G.investimento![0]!.id);
  p.jogar(id, 'encerrarTurno');
};

describe('cartas', () => {
  it('10 Missões com imagem, e recompensas iguais às das artes', () => {
    const todas = criarMissoes();
    expect(todas.every((m) => existsSync(`public/cartas/${m.imagem}.webp`))).toBe(true);
    expect(todas.map((m) => m.estrelas)).toEqual([1, 2, 3, 2, 3, 2, 2, 3, 3, 2]);
  });
});

describe('Acervo', () => {
  it('revela 1 carta por turno, esconde as outras e troca a Missão que ninguém tentou', () => {
    const p = campanha('Infiltração I', [], []);
    expect(p.G.missao!.acervo).toHaveLength(6);
    for (let turno = 1; turno <= 6; turno++) {
      expect(p.G.missao!.acervo.filter((c) => c.revelada)).toHaveLength(turno);
      expect(p.visaoDe('1').missao!.acervo.filter((c) => c.carta)).toHaveLength(turno);
      passarTurno(p);
    }
    expect(p.G.missao!.carta.nome).toBe('Invasão I');
    expect(p.G.missao!.acervo.every((c) => !c.revelada)).toBe(true);
    expect(p.G.pilhas.missao.descarte.map((m) => m.nome)).toEqual(['Infiltração I']);
  });
});

describe('requisitos', () => {
  const tentar = (nome: string, ...niveis: number[]) => {
    const base = niveis.map((n, i) => unidade(mecha(n, `m${i}`), piloto(5, `p${i}`)));
    const p = campanha(nome, base, niveis.map((_, i) => fogo(1, `x${i}`)));
    p.jogar('0', 'receberRecursos');
    return p.jogar('0', 'investirEmMissao', base.map((u) => u.id));
  };
  it('nível máximo, nível mínimo e quantidade de Mechas', () => {
    expect(tentar('Infiltração I', 5)).toBe(true);
    expect(tentar('Infiltração I', 5, 6)).toBe(false);
    expect(tentar('Extração', 8)).toBe(true);
    expect(tentar('Extração', 7)).toBe(false);
    expect(tentar('Escolta', 9, 9)).toBe(true);
    expect(tentar('Escolta', 9, 9, 9)).toBe(false);
    expect(tentar('Interceptação', 7)).toBe(true);
    expect(tentar('Interceptação', 8)).toBe(false);
  });
});

describe('combate', () => {
  it('forma os pares pela ordem do Acervo, sem nível de território, e quem está à esquerda defende', () => {
    const p = campanha('Infiltração I', [unidade(mecha(5), piloto(9))], [fogo(1)]);
    const doAcervo = (tipo: string) => p.G.missao!.acervo.filter((c) => c.carta!.tipo === tipo).map((c) => c.carta!.id);
    const [mechas, pilotos] = [doAcervo('mecha'), doAcervo('piloto')];
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investirEmMissao', ['u-m5']);
    const c = p.G.combate!;
    expect(c.unidades.defesa.map((u) => [u.mecha!.id, u.piloto!.id])).toEqual(mechas.map((m, i) => [m, pilotos[i]]));
    expect(c.jogadores.defesa).toBe('1');
    expect(c.fogoDefesa).toHaveLength(2);
    expect(c.territorio).toBeNull();
  });
  it('cumprida: dá estrelas, mas não Recursos; descarta o Acervo e prepara outra Missão', () => {
    const p = campanha('Infiltração II', [unidade(mecha(5), piloto(9))], [fogo(1)]);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investirEmMissao', ['u-m5']);
    p.jogar('0', 'passarFogo');
    p.jogar('1', 'passarFogo');
    const eu = p.G.jogadores['0']!;
    expect(eu.missoes.map((m) => m.nome)).toEqual(['Infiltração II']);
    expect([estrelas(eu), estrelasDosTerritorios(eu)]).toEqual([2, 0]);
    expect(eu.base[0]!.destacada).toBe(true);
    expect(eu.base[0]!.piloto!.ranking).toHaveLength(1);
    expect(p.G.pilhas.mecha.descarte.map((m) => m.id).sort()).toEqual(['dm1', 'dm2', 'dm3']);
    expect(p.G.missao!.carta.nome).toBe('Invasão I');
    expect(p.etapa).toBe('reagrupamento');
  });
  it('fracassada: a Missão é descartada e ninguém é promovido', () => {
    const p = campanha('Infiltração II', [unidade(mecha(2), piloto(1))], [fogo(1)], 9);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investirEmMissao', ['u-m2']);
    p.jogar('1', 'passarFogo');
    p.jogar('0', 'passarFogo');
    expect(p.G.jogadores['0']!.missoes).toEqual([]);
    expect(p.G.pilhas.missao.descarte.map((m) => m.nome)).toEqual(['Infiltração II']);
    expect(p.G.pilhas.ranking.deck).toHaveLength(20);
  });
  it('Interceptação: o atacante gasta no máximo 1 carta por Mecha enviado', () => {
    const p = campanha('Interceptação', [unidade(mecha(7), piloto(10))], [fogo(1), fogo(2)], 6);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investirEmMissao', ['u-m7']);
    const alvo = p.G.combate!.unidades.defesa[0]!.id;
    expect(p.jogar('0', 'jogarFogo', 'f1', alvo)).toBe(true);
    expect(p.jogar('1', 'jogarFogo', p.G.combate!.fogoDefesa![0]!.id, 'u-m7')).toBe(true);
    // O ataque esgotou o limite e passou sozinho: a vez volta à defesa.
    expect(p.jogar('0', 'jogarFogo', 'f2', alvo)).toBe(false);
    expect(p.ator).toBe('1');
  });
});
