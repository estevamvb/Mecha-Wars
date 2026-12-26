import { describe, expect, it } from 'vitest';
import { verificarVitoria } from '../src/regras/vitoria';
import type { Estado } from '../src/regras/tipos';
import { fogo, mecha, partida, piloto, recurso, unidade, type Partida } from './apoio';

const NADA = { mechas: [], pilotos: [], fogo: [] };

/** Entra na guerra com um cenário montado. Turno 1 é do jogador 0. */
function emGuerra(preparar: (G: Estado) => void, n = 2): Partida {
  const p = partida(n, 'cenario', preparar);
  for (let i = n - 1; i >= 0; i--) p.jogar(String(i), 'confirmarSelecao', NADA);
  return p;
}
const passarTurno = (p: Partida, j: string) => {
  p.jogar(j, 'receberRecursos');
  p.jogar(j, 'investir');
  p.jogar(j, 'escolherInvestimento', p.G.investimento![0]!.id);
  p.jogar(j, 'encerrarTurno');
};

describe('seleção inicial', () => {
  it('começa pelo último jogador e segue até o primeiro', () => {
    const p = partida(3, 'a');
    const ordem = [p.ator];
    while (p.ctx.phase === 'selecao') {
      p.jogar(p.ator, 'confirmarSelecao', NADA);
      if (p.ctx.phase === 'selecao') ordem.push(p.ator);
    }
    expect(ordem).toEqual(['2', '1', '0']);
    expect(p.ator).toBe('0');
    expect(p.etapa).toBe('preparacao');
  });
  it('recusa mais de 30 pontos e repõe o mercado', () => {
    const p = partida(2, 'a', (G) => { G.mercado.mecha = [10, 9, 8, 7].map((n) => mecha(n)); });
    expect(p.jogar('1', 'confirmarSelecao', { ...NADA, mechas: ['m10', 'm9', 'm8', 'm7'] })).toBe(false);
    expect(p.jogar('1', 'confirmarSelecao', { ...NADA, mechas: ['m10', 'm9', 'm8'] })).toBe(true);
    expect(p.G.mercado.mecha.every(Boolean)).toBe(true);
  });
});

describe('mercado e recursos', () => {
  it('recebe 1 Recurso, mais 1 por estrela', () => {
    const p = emGuerra((G) => {
      G.jogadores['0']!.territorios = [{ carta: G.independentes.pop()!, protecao: 0 }];
    });
    const estrelas = p.G.jogadores['0']!.territorios[0]!.carta.estrelas;
    p.jogar('0', 'receberRecursos');
    expect(p.G.jogadores['0']!.recursos).toHaveLength(1 + estrelas);
  });
  it('recusa pagamento insuficiente e desperdiça o excedente', () => {
    const p = emGuerra((G) => {
      G.mercado.mecha[0] = mecha(5);
      G.jogadores['0']!.recursos = [
        recurso(3), recurso(4),
      ];
    });
    p.jogar('0', 'receberRecursos');
    const pedido = { ...NADA, mechas: ['m5'] };
    expect(p.jogar('0', 'comprarNoMercado', pedido, ['r4'])).toBe(false);
    expect(p.jogar('0', 'comprarNoMercado', pedido, ['r3', 'r4'])).toBe(true);
    expect(p.G.jogadores['0']!.recursos.some((r) => r.id === 'r3' || r.id === 'r4')).toBe(false);
    expect(p.etapa).toBe('reagrupamento');
  });
});

describe('ataque a território independente', () => {
  const cenario = (G: Estado) => {
    G.independentes = [{ id: 't', imagem: '', nome: 'T', cor: 'azul', nivel: 3, estrelas: 1 },
      { id: 't2', imagem: '', nome: 'T2', cor: 'azul', nivel: 3, estrelas: 1 }];
    G.jogadores['0']!.base = [unidade(mecha(8), piloto(6)), unidade(mecha(2), piloto(1))];
    G.jogadores['0']!.fogo = [fogo(9), fogo(4)];
    G.pilhas.mecha.deck.unshift(mecha(5, 'def'));
    G.pilhas.piloto.deck.unshift(piloto(4, 'pdef'));
    G.pilhas.fogo.deck.unshift(fogo(1, 'fdef'));
  };
  const alvo = { territorioId: 't', dono: null };

  it('o Reconhecimento mostra o Mecha que vai defender, só para o atacante', () => {
    const p = emGuerra(cenario);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvo);
    expect(p.visaoDe('0').reconhecimento!.map((m) => m.id)).toEqual(['def']);
    expect(p.visaoDe('1').reconhecimento).toBeNull();
    p.jogar('0', 'atacar', ['u-m8']);
    expect(p.G.combate!.unidades.defesa[0]!.mecha!.id).toBe('def');
  });

  it('limita os Mechas às cartas de Poder de Fogo na mão', () => {
    const p = emGuerra((G) => { cenario(G); G.jogadores['0']!.fogo = [fogo(4)]; });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvo);
    expect(p.jogar('0', 'atacar', ['u-m8', 'u-m2'])).toBe(false);
    expect(p.jogar('0', 'atacar', ['u-m8'])).toBe(true);
  });

  it('resolve o combate, conquista e protege o território', () => {
    const p = emGuerra(cenario);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvo);
    p.jogar('0', 'atacar', ['u-m8']);
    // Comandante nível 6 contra 4: o atacante começa.
    expect(p.ator).toBe('0');
    expect(p.jogar('0', 'jogarFogo', 'f9', 'u-def')).toBe(false); // acima do Mecha nível 8
    expect(p.jogar('0', 'jogarFogo', 'f4', 'u-def')).toBe(true);
    expect(p.ator).toBe('1');
    expect(p.jogar('0', 'passarFogo')).toBe(false); // fora da vez
    p.jogar('1', 'jogarFogo', 'fdef', 'u-m8');
    p.jogar('0', 'passarFogo');
    // 8 + 6 - 1 = 13 contra 5 + 4 - 4 + 3 = 8.
    expect(p.G.ultimoCombate).toMatchObject({ forcaAtaque: 13, forcaDefesa: 8, conquistado: true });
    expect(p.G.jogadores['0']!.territorios[0]!.protecao).toBe(2);
    expect(p.G.jogadores['0']!.base.find((u) => u.id === 'u-m8')!.destacada).toBe(true);
    expect(p.G.pilhas.mecha.descarte.map((m) => m.id)).toContain('def');
  });

  it('empate de força é fracasso do atacante', () => {
    const p = emGuerra((G) => {
      cenario(G);
      G.jogadores['0']!.base = [unidade(mecha(6), piloto(6))];
    });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvo);
    p.jogar('0', 'atacar', ['u-m6']);
    p.jogar('0', 'passarFogo');
    p.jogar('1', 'passarFogo');
    expect(p.G.ultimoCombate).toMatchObject({ forcaAtaque: 12, forcaDefesa: 12, conquistado: false });
    expect(p.G.independentes).toHaveLength(2);
  });
});

describe('ataque a outra Facção', () => {
  const cenario = (protecao: number) => (G: Estado) => {
    G.jogadores['0']!.base = [unidade(mecha(8), piloto(6))];
    G.jogadores['0']!.fogo = [fogo(4)];
    G.jogadores['1']!.base = [unidade(mecha(3), piloto(2))];
    G.jogadores['1']!.territorios = [{ carta: G.independentes.pop()!, protecao }];
  };
  const alvoDe = (p: Partida) =>
    ({ territorioId: p.G.jogadores['1']!.territorios[0]!.carta.id, dono: '1' });

  it('o defensor pode entregar o território, e com 2 jogadores o atacante não fica Destacado', () => {
    const p = emGuerra(cenario(0));
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvoDe(p));
    p.jogar('0', 'atacar', ['u-m8']);
    expect(p.ator).toBe('1');
    p.jogar('1', 'defender', []);
    expect(p.G.jogadores['0']!.territorios).toHaveLength(1);
    expect(p.G.jogadores['0']!.base[0]!.destacada).toBe(false);
  });
  it('com 3 jogadores o atacante fica Destacado', () => {
    const p = emGuerra(cenario(0), 3);
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', alvoDe(p));
    p.jogar('0', 'atacar', ['u-m8']);
    p.jogar('1', 'defender', []);
    expect(p.G.jogadores['0']!.base[0]!.destacada).toBe(true);
  });
  it('a proteção dura até o fim do próximo turno do conquistador', () => {
    const p = emGuerra(cenario(1));
    p.jogar('0', 'receberRecursos');
    expect(p.jogar('0', 'reconhecer', alvoDe(p))).toBe(false);
    p.jogar('0', 'investir');
    p.jogar('0', 'escolherInvestimento', p.G.investimento![0]!.id);
    p.jogar('0', 'encerrarTurno');
    passarTurno(p, '1');
    p.jogar('0', 'receberRecursos');
    expect(p.jogar('0', 'reconhecer', alvoDe(p))).toBe(true);
  });
});

describe('recuo', () => {
  const preparado = (dono: null | '1') => {
    const p = emGuerra((G) => {
      G.jogadores['0']!.base = [unidade(mecha(3), piloto(6))];
      G.jogadores['0']!.fogo = [fogo(4)];
      G.jogadores['1']!.fogo = [fogo(5), fogo(2)];
      G.jogadores['1']!.territorios = [{ carta: G.independentes.pop()!, protecao: 0 }];
      G.pilhas.fogo.deck.unshift(fogo(1, 'topo'));
    });
    p.jogar('0', 'receberRecursos');
    const territorioId = dono ? p.G.jogadores['1']!.territorios[0]!.carta.id : p.G.independentes[0]!.id;
    p.jogar('0', 'reconhecer', { territorioId, dono });
    p.jogar('0', 'recuar');
    return p;
  };
  it('a Facção defensora joga 1 carta da mão, sem limite de nível, e o turno segue', () => {
    const p = preparado('1');
    expect([p.etapa, p.ator]).toEqual(['revide', '1']);
    expect(p.jogar('1', 'jogarRevide', 'f4', 'u-m3')).toBe(false); // carta do atacante
    expect(p.jogar('1', 'jogarRevide', 'f5', 'u-m3')).toBe(true);
    expect(p.G.jogadores['0']!.base.find((u) => u.id === 'u-p6')).toMatchObject({ mecha: null, exposto: true });
    expect(p.G.jogadores['1']!.fogo.map((f) => f.id)).toEqual(['f2']);
    expect([p.etapa, p.ator]).toEqual(['reagrupamento', '0']);
  });
  it('território independente revida com a carta do topo do deck', () => {
    const p = preparado(null);
    expect(p.G.revide!.carta!.id).toBe('topo');
    expect(p.jogar('1', 'jogarRevide', 'f5', 'u-m3')).toBe(false);
    expect(p.jogar('1', 'jogarRevide', 'topo', 'u-m3')).toBe(true);
    expect(p.G.jogadores['0']!.base[0]!.danos).toHaveLength(1);
  });
  it('o defensor pode abrir mão', () => {
    const p = preparado(null);
    expect(p.jogar('1', 'jogarRevide', null, null)).toBe(true);
    expect(p.G.pilhas.fogo.descarte.map((f) => f.id)).toEqual(['topo']);
    expect(p.etapa).toBe('reagrupamento');
  });
});

describe('reagrupamento e vitória', () => {
  it('exige pagar o Dano inteiro para reparar', () => {
    const p = emGuerra((G) => {
      G.jogadores['0']!.base = [unidade(mecha(8), piloto(6), [fogo(5)])];
      G.jogadores['0']!.recursos = [
        recurso(3), recurso(4),
      ];
    });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investir');
    p.jogar('0', 'escolherInvestimento', p.G.investimento![0]!.id);
    expect(p.jogar('0', 'reparar', ['f5'], ['r4'])).toBe(false);
    expect(p.jogar('0', 'reparar', ['f5'], ['r3', 'r4'])).toBe(true);
    expect(p.G.jogadores['0']!.base[0]!.danos).toHaveLength(0);
  });
  it('não encerra o turno com mais de 10 cartas na mão', () => {
    const p = emGuerra((G) => {
      G.jogadores['0']!.fogo = Array.from({ length: 10 }, (_, i) => fogo(1, `x${i}`));
    });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investir');
    p.jogar('0', 'escolherInvestimento', p.G.investimento![0]!.id);
    expect(p.jogar('0', 'encerrarTurno')).toBe(false);
    expect(p.jogar('0', 'descartar', ['x0', 'x1', 'x2'])).toBe(false);
    expect(p.jogar('0', 'descartar', ['x0', 'x1'])).toBe(true);
    expect(p.jogar('0', 'encerrarTurno')).toBe(true);
  });
  it('termina quando alguém tem 8 estrelas no fim do turno', () => {
    const p = emGuerra((G) => {
      G.jogadores['0']!.territorios = [
        { carta: { ...G.independentes[0]!, id: 'z', estrelas: 8 }, protecao: 0 }];
    });
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'investir');
    p.jogar('0', 'escolherInvestimento', p.G.investimento![0]!.id);
    p.jogar('0', 'descartar', p.G.jogadores['0']!.recursos.slice(10).map((r) => r.id));
    p.jogar('0', 'encerrarTurno');
    expect(p.ctx.gameover).toEqual({ motivo: 'estrelas', vencedores: ['0'] });
  });
});

describe('pontos de vitória', () => {
  it('10 estrelas prateadas valem 1 dourada na comparação, mas não encerram a partida', () => {
    const p = partida(2, 'x');
    const G = structuredClone(p.G);
    const territorio = (estrelas: number) => [{ carta: { ...G.independentes[0]!, estrelas }, protecao: 0 }];
    G.jogadores['0']!.territorios = territorio(7);
    G.jogadores['0']!.fogo = Array.from({ length: 10 }, (_, i) => fogo(1, `x${i}`));
    expect(verificarVitoria(G)).toBeNull();
    G.jogadores['1']!.territorios = territorio(8);
    expect(verificarVitoria(G)!.vencedores).toEqual(['0', '1']);
    G.jogadores['0']!.base = Array.from({ length: 5 }, (_, i) => unidade(mecha(1, `a${i}`), piloto(1, `b${i}`)));
    expect(verificarVitoria(G)!.vencedores).toEqual(['0']);
  });
});

describe('informação oculta', () => {
  it('esconde decks e mãos alheias, e mostra a própria mão', () => {
    const p = emGuerra((G) => { G.jogadores['0']!.fogo = [fogo(4)]; });
    const visao = p.visaoDe('1');
    expect(visao.jogadores['0']!.fogo).toEqual([null]);
    expect(visao.pilhas.mecha.deck.every((c) => c === null)).toBe(true);
    expect(p.visaoDe('0').jogadores['0']!.fogo[0]!.id).toBe('f4');
  });
});
