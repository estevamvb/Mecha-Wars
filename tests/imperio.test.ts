import { describe, expect, it } from 'vitest';
import { IMPERIO } from '../src/regras/config';
import { alvoAutomatico, alvoDoImperio } from '../src/regras/imperio';
import type { Estado, Unidade } from '../src/regras/tipos';
import { estrelas, verificarVitoria } from '../src/regras/vitoria';
import { fogo, mecha, partida, piloto, unidade, type Partida } from './apoio';

const NADA = { mechas: [], pilotos: [], fogo: [] };
const semSorteio = <T>(x: T[]) => x;

function guerra(n: number, preparar: (G: Estado) => void = () => {}): Partida {
  const p = partida(n, 'imperio', (G) => { G.missao = null; preparar(G); }, true);
  for (let i = n - 1; i >= 0; i--) p.jogar(String(i), 'confirmarSelecao', NADA);
  return p;
}
/** Joga um turno sem ataque; o Império age em seguida. */
function investirEEncerrar(p: Partida, j = '0') {
  p.jogar(j, 'receberRecursos');
  p.jogar(j, 'investir');
  p.jogar(j, 'escolherInvestimento', p.G.investimento![0]!.id);
  p.jogar(j, 'encerrarTurno');
}
const exercito = (...niveis: number[]): Unidade[] =>
  niveis.map((n, i) => unidade(mecha(n, `im${i}`), piloto(1, `ip${i}`)));
/** O Império tem 6 unidades, e o jogador 0, um território sem proteção. */
const cerco = (G: Estado) => {
  G.jogadores[IMPERIO]!.base = exercito(3, 9, 4, 8, 2, 7);
  G.jogadores['0']!.territorios = [{ carta: G.independentes.find((t) => t.nivel === 11)!, protecao: 0 }];
};
const doImperio = (p: Partida) => p.G.jogadores[IMPERIO]!;

describe('preparação da partida', () => {
  it('o solo usa os territórios de 2 jogadores e revela 3 Conquistas', () => {
    const p = guerra(1);
    expect(new Set(p.G.independentes.map((t) => t.cor)).size).toBe(2);
    expect(p.G.conquistas).toHaveLength(3);
    expect(doImperio(p).secreta).toBeNull();
  });
  it('o modo competitivo não tem Império', () => {
    expect(partida(2, 'x').G.jogadores[IMPERIO]).toBeUndefined();
  });
});

describe('turno do Império', () => {
  it('com menos de 6 unidades, recruta 1 Mecha e 1 Piloto dos decks, e a vez volta ao jogador', () => {
    const p = guerra(1, (G) => { G.pilhas.mecha.deck.unshift(mecha(5, 'novo')); G.pilhas.piloto.deck.unshift(piloto(4, 'np')); });
    investirEEncerrar(p);
    expect(doImperio(p).base.map((u) => [u.mecha!.id, u.piloto!.id])).toEqual([['novo', 'np']]);
    expect([p.ator, p.etapa]).toEqual(['0', 'preparacao']);
    expect(p.G.imperio!.relatorio.join()).toContain('recrutou novo');
  });
  it('joga depois do turno de cada jogador', () => {
    const p = guerra(2);
    investirEEncerrar(p, '0');
    expect(doImperio(p).base).toHaveLength(1);
    investirEEncerrar(p, '1');
    expect(doImperio(p).base).toHaveLength(2);
    expect(p.ator).toBe('0');
  });
  it('com 6 unidades, ataca com as 3 maiores, e o dono do território defende', () => {
    const p = guerra(1, (G) => { cerco(G); G.jogadores['0']!.base = [unidade(mecha(6), piloto(5))]; });
    investirEEncerrar(p);
    expect([p.ator, p.etapa]).toEqual(['0', 'defesa']);
    expect(p.G.atacantes.map((u) => u.mecha!.nivel)).toEqual([9, 8, 7]);
    p.jogar('0', 'defender', ['u-m6']);
    const c = p.G.combate;
    // Uma carta do deck por Mecha: em jogo, em dano ou no descarte.
    if (c) expect(c.jogadas.ataque.length + c.fogoNaMesa.ataque!.length).toBe(3);
  });
  it('vence, toma o território, ganha 1 estrela pelo combate e o turno do jogador recomeça', () => {
    const p = guerra(1, (G) => { cerco(G); G.jogadores['0']!.base = [unidade(mecha(1), piloto(1))]; });
    investirEEncerrar(p);
    p.jogar('0', 'defender', ['u-m1']);
    while (p.G.combate) p.jogar('0', 'passarFogo');
    expect(p.G.imperio!.relatorio.join()).toContain('O Império');
    expect(doImperio(p)).toMatchObject({ vitoriasDeCombate: 1 });
    expect(doImperio(p).territorios).toHaveLength(1);
    expect(doImperio(p).base).toHaveLength(6);
    expect(p.G.pilhas.ranking.deck).toHaveLength(20);
    expect([p.ator, p.etapa]).toEqual(['0', 'preparacao']);
    // As que atacaram não defendem até o próximo turno do Império.
    expect(doImperio(p).base.filter((u) => u.destacada)).toHaveLength(3);
  });
  it('território entregue vale o território, mas não a Vitória de Combate', () => {
    const p = guerra(1, cerco);
    investirEEncerrar(p);
    p.jogar('0', 'defender', []);
    expect(doImperio(p).territorios).toHaveLength(1);
    expect(doImperio(p).vitoriasDeCombate).toBe(0);
    expect(p.etapa).toBe('preparacao');
  });
  it('sem território para atacar, recruta mesmo com 6 unidades', () => {
    const p = guerra(1, (G) => { G.jogadores[IMPERIO]!.base = exercito(1, 1, 1, 1, 1, 1); });
    investirEEncerrar(p);
    expect(doImperio(p).base).toHaveLength(7);
  });
  it('repara só a maior carta de Dano', () => {
    const p = guerra(1, (G) => {
      G.jogadores[IMPERIO]!.base = [
        unidade(mecha(9, 'x'), piloto(1, 'px'), [fogo(2), fogo(5)]), unidade(mecha(9, 'y'), piloto(1, 'py'), [fogo(4)])];
    });
    investirEEncerrar(p);
    expect(doImperio(p).base.flatMap((u) => u.danos.map((d) => d.nivel))).toEqual([2, 4]);
  });
  it('no cooperativo, quem defende é o dono do território, mesmo fora da vez', () => {
    const p = guerra(2, (G) => {
      G.jogadores[IMPERIO]!.base = exercito(3, 9, 4, 8, 2, 7);
      G.jogadores['1']!.territorios = [{ carta: G.independentes.pop()!, protecao: 0 }];
    });
    investirEEncerrar(p, '0');
    expect([p.ator, p.etapa]).toEqual(['1', 'defesa']);
    p.jogar('1', 'defender', []);
    expect([p.ator, p.etapa]).toEqual(['1', 'preparacao']);
  });
});

describe('escolhas do Império', () => {
  const G = (preparar: (G: Estado) => void) => { const g = structuredClone(guerra(2).G); preparar(g); return g; };
  it('ataca quem tem mais estrelas, no maior território sem proteção', () => {
    const g = G((e) => {
      const [a, b, c, d] = [13, 12, 11, 11].map((nivel, i) => ({ ...e.independentes[i]!, nivel }));
      e.jogadores['0']!.territorios = [{ carta: d!, protecao: 0 }];
      e.jogadores['1']!.territorios = [{ carta: a!, protecao: 1 }, { carta: c!, protecao: 0 }, { carta: b!, protecao: 0 }];
    });
    const alvo = alvoDoImperio(g, semSorteio)!;
    expect(alvo.dono).toBe('1');
    expect(alvo.territorioId).toBe(g.jogadores['1']!.territorios[2]!.carta.id);
  });
  it('mira o Mecha de maior nível; no empate, o Piloto de maior nível', () => {
    const us = [unidade(mecha(5, 'a'), piloto(2, 'pa')), unidade(mecha(7, 'b'), piloto(1, 'pb')), unidade(mecha(7, 'c'), piloto(4, 'pc'))];
    expect(alvoAutomatico(us, fogo(3), semSorteio)!.id).toBe('u-c');
  });
});

describe('ataque ao Império', () => {
  const invasao = (G: Estado) => {
    G.jogadores['0']!.base = [unidade(mecha(9), piloto(9)), unidade(mecha(8), piloto(8))];
    G.jogadores['0']!.fogo = [fogo(9), fogo(8)];
    G.jogadores[IMPERIO]!.territorios = [{ carta: G.independentes.find((t) => t.nivel === 11)!, protecao: 0 }];
  };
  const atacar = (p: Partida) => {
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', { territorioId: doImperio(p).territorios[0]!.carta.id, dono: IMPERIO });
    p.jogar('0', 'atacar', ['u-m9', 'u-m8']);
  };
  it('defende com as 2 maiores unidades prontas e 1 Poder de Fogo do deck por Mecha atacante', () => {
    const p = guerra(1, (G) => { invasao(G); G.jogadores[IMPERIO]!.base = exercito(2, 6, 5); });
    atacar(p);
    const c = p.G.combate!;
    expect(c.unidades.defesa.map((u) => u.mecha!.nivel)).toEqual([6, 5]);
    expect(c.fogoNaMesa.defesa).toHaveLength(2);
    expect(p.ator).toBe('0');
    p.jogar('0', 'jogarFogo', 'f9', c.unidades.defesa[0]!.id);
    // O Império respondeu sozinho, ou não tinha carta permitida; a vez volta ao jogador, se ele puder jogar.
    if (p.G.combate) expect(p.ator).toBe('0');
  });
  it('quem defendeu fica Destacado; o próximo ataque enfrenta as unidades seguintes', () => {
    const p = guerra(1, (G) => { invasao(G); G.jogadores[IMPERIO]!.base = exercito(9, 9, 1); G.jogadores['0']!.base = [unidade(mecha(9), piloto(1)), unidade(mecha(8), piloto(1))]; });
    atacar(p);
    while (p.G.combate) p.jogar('0', 'passarFogo');
    const base = doImperio(p).base;
    expect(base.filter((u) => u.destacada).every((u) => u.mecha!.nivel === 9)).toBe(true);
    expect(base.find((u) => u.mecha!.nivel === 1)!.destacada).toBe(false);
  });
  it('sem defensores, o território cai sem combate', () => {
    const p = guerra(1, invasao);
    atacar(p);
    expect(p.G.ultimoCombate).toMatchObject({ semDefesa: true, conquistado: true, defensor: IMPERIO });
    expect(p.G.jogadores['0']!.territorios).toHaveLength(1);
  });
  it('aliados não se atacam', () => {
    const p = guerra(2, (G) => {
      invasao(G);
      G.jogadores['1']!.territorios = [{ carta: G.independentes.pop()!, protecao: 0 }];
    });
    p.jogar('0', 'receberRecursos');
    expect(p.jogar('0', 'reconhecer', { territorioId: p.G.jogadores['1']!.territorios[0]!.carta.id, dono: '1' })).toBe(false);
  });
});

describe('defesa automática no solo', () => {
  const cenario = (G: Estado) => {
    G.jogadores['0']!.base = [unidade(mecha(9), piloto(9))];
    G.jogadores['0']!.fogo = [fogo(1), fogo(2)];
  };
  it('o território independente saca, atira e passa sozinho', () => {
    const p = guerra(1, cenario);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', { territorioId: p.G.independentes.find((t) => t.nivel === 11)!.id, dono: null });
    p.jogar('0', 'atacar', ['u-m9']);
    let passos = 0;
    while (p.G.combate) {
      expect(p.ator).toBe('0');
      p.jogar('0', 'passarFogo');
      expect(++passos).toBeLessThan(10);
    }
    expect(p.G.ultimoCombate!.independente).toBe(true);
    expect(doImperio(p).vitoriasDeCombate).toBe(0);
  });
  it('o recuo é punido com a carta do topo, sem esperar ninguém', () => {
    const p = guerra(1, (G) => { cenario(G); G.pilhas.fogo.deck.unshift(fogo(3, 'topo')); });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', { territorioId: p.G.independentes[0]!.id, dono: null });
    p.jogar('0', 'recuar');
    expect(p.G.jogadores['0']!.base[0]!.danos.map((d) => d.id)).toEqual(['topo']);
    expect(p.etapa).toBe('reagrupamento');
  });
});

describe('vitória contra o Império', () => {
  const com = (a: number, b: number, imperio: number) => {
    const G = structuredClone(guerra(2).G);
    const terra = (estrelas: number) => [{ carta: { ...G.independentes[0]!, estrelas }, protecao: 0 }];
    if (a) G.jogadores['0']!.territorios = terra(a);
    if (b) G.jogadores['1']!.territorios = terra(b);
    if (imperio) G.jogadores[IMPERIO]!.territorios = terra(imperio);
    return G;
  };
  it('os jogadores somam estrelas e vencem juntos', () => {
    expect(verificarVitoria(com(4, 3, 0))).toBeNull();
    expect(verificarVitoria(com(5, 3, 0))).toEqual({ motivo: 'estrelas', vencedores: ['0', '1'] });
  });
  it('o Império vence com 8, contando as Vitórias de Combate', () => {
    const G = com(3, 3, 5);
    G.jogadores[IMPERIO]!.vitoriasDeCombate = 3;
    expect(estrelas(G.jogadores[IMPERIO]!)).toBe(8);
    expect(verificarVitoria(G)!.vencedores).toEqual([IMPERIO]);
  });
});
