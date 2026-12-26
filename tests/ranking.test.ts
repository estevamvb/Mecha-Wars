import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { criarRanking } from '../src/dados/ranking';
import { especiais, forcaTotal } from '../src/regras/combate';
import type { EfeitoRanking, Fogo, Unidade } from '../src/regras/tipos';
import { forcaUnidade, nivelDoPiloto } from '../src/regras/unidades';
import { fogo, mecha, partida, piloto, unidade, type Partida } from './apoio';

const NADA = { mechas: [], pilotos: [], fogo: [] };
const com = (u: Unidade, ...efeitos: EfeitoRanking[]): Unidade => ({
  ...u, piloto: { ...u.piloto!, ranking: efeitos.map((e, i) =>
    criarRanking().filter((r) => r.efeito === e)[efeitos.indexOf(e) === i ? 0 : 1]!) },
});

/** Facção 1 (jogador 0) ataca um território de nível 11 da Facção 2, que defende com tudo. */
function duelo(ataque: Unidade[], maoAtaque: Fogo[], defesa: Unidade[], maoDefesa: Fogo[]): Partida {
  const p = partida(2, 'duelo', (G) => {
    Object.assign(G.jogadores['0']!, { base: ataque, fogo: maoAtaque });
    Object.assign(G.jogadores['1']!, { base: defesa, fogo: maoDefesa });
    G.jogadores['1']!.territorios = [{ carta: G.independentes.find((t) => t.nivel === 11)!, protecao: 0 }];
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
const dupla = () => [unidade(mecha(1, 'a1'), piloto(1, 'pa1')), unidade(mecha(1, 'a2'), piloto(1, 'pa2'))];

describe('cartas', () => {
  it('20 cartas, 2 de cada, com imagem', () => {
    const todas = criarRanking();
    expect(new Set(todas.map((r) => r.id)).size).toBe(20);
    expect(todas.every((r) => existsSync(`public/cartas/${r.imagem}.webp`))).toBe(true);
  });
});

describe('níveis', () => {
  it('Experiência vale sempre; as Táticas, só no lado certo; sem Mecha, nada vale', () => {
    const u = com(A(), 'experiencia', 'ofensiva', 'defensiva');
    expect([nivelDoPiloto(u), nivelDoPiloto(u, 'ataque'), nivelDoPiloto(u, 'defesa')]).toEqual([11, 15, 15]);
    expect(nivelDoPiloto(com(A(), 'ofensiva'), 'defesa')).toBe(9);
    expect(forcaUnidade(com(A(), 'ofensiva'), 'ataque')).toBe(19);
    expect(nivelDoPiloto({ ...com(A(), 'experiencia'), mecha: null })).toBe(9);
  });
  it('o nível com Ranking define o Comandante', () => {
    const p = duelo([unidade(mecha(6), piloto(5))], [fogo(1)], [com(D(), 'defensiva')], [fogo(4)]);
    expect(p.ator).toBe('1');
    expect(forcaTotal(p.G.combate!, 'defesa')).toBe(11 + 7 + 2 + 4);
  });
});

describe('defesas', () => {
  it('Manobras evasivas descarta só a primeira carta contra o Mecha do Piloto', () => {
    const p = duelo([A()], [fogo(3), fogo(2)], [com(D(), 'manobras')], [fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    expect(p.G.combate!.unidades.defesa[0]!.danos).toEqual([]);
    expect(p.G.pilhas.fogo.descarte.map((f) => f.id)).toContain('f3');
    p.jogar('1', 'passarFogo');
    p.jogar('0', 'jogarFogo', 'f2', 'u-m7');
    expect(p.G.combate!.unidades.defesa[0]!.danos).toHaveLength(1);
  });
  it('Interceptar pausa o disparo, anula com 1 carta da mão e só funciona uma vez', () => {
    const p = duelo([A()], [fogo(3), fogo(2)], [com(D(), 'interceptar')], [fogo(4), fogo(1)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    expect(p.ator).toBe('1');
    expect(p.jogar('1', 'passarFogo')).toBe(false);
    expect(p.jogar('1', 'interceptar', 'f3')).toBe(false);
    expect(p.jogar('1', 'interceptar', 'f1')).toBe(true);
    expect(p.G.combate!.unidades.defesa[0]!.danos).toEqual([]);
    expect(p.G.jogadores['1']!.fogo.map((f) => f.id)).toEqual(['f4']);
    expect(p.ator).toBe('1'); // agora na vez normal da defesa
    p.jogar('1', 'passarFogo');
    p.jogar('0', 'jogarFogo', 'f2', 'u-m7');
    expect(p.G.combate!.disparo).toBeNull();
    expect(p.G.combate!.unidades.defesa[0]!.danos).toHaveLength(1);
  });
  it('é possível não interceptar', () => {
    const p = duelo([A()], [fogo(3), fogo(2)], [com(D(), 'interceptar')], [fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    expect(p.jogar('1', 'interceptar', null)).toBe(true);
    expect(p.G.combate!.unidades.defesa[0]!.danos).toHaveLength(1);
  });
  it('Liderança passa a escolha do alvo para quem recebe a carta', () => {
    const p = duelo([A()], [fogo(3), fogo(2)], [com(D(), 'lideranca'), unidade(mecha(8), piloto(1))], [fogo(4)]);
    p.jogar('0', 'jogarFogo', 'f3', 'u-m7');
    expect(p.ator).toBe('1');
    expect(p.jogar('0', 'escolherAlvo', 'u-m7')).toBe(false);
    expect(p.jogar('1', 'escolherAlvo', 'u-m8')).toBe(true);
    expect(p.G.combate!.unidades.defesa.map((u) => u.danos.length)).toEqual([0, 1]);
  });
});

describe('ataques especiais', () => {
  const tres = () => [fogo(1), fogo(2), fogo(10)];
  const ids = ['f1', 'f2', 'f10'];
  it('Ataque coordenado exige 3 Mechas ativos e 3 cartas', () => {
    const so = duelo([com(A(), 'coordenado')], tres(), [D()], [fogo(4)]);
    expect(so.jogar('0', 'usarHabilidade', 'coordenado', 'u-m6', 'u-m7', ids)).toBe(false);
    const p = duelo([com(A(), 'coordenado'), ...dupla()], tres(), [D()], [fogo(4)]);
    expect(p.jogar('0', 'usarHabilidade', 'coordenado', 'u-m6', 'u-m7', ['f1', 'f2'])).toBe(false);
    expect(p.jogar('0', 'usarHabilidade', 'coordenado', 'u-m6', 'u-m7', ids)).toBe(true);
    const [alvo] = p.G.combate!.unidades.defesa;
    expect([alvo!.mecha, alvo!.exposto]).toEqual([null, true]);
    expect(p.G.jogadores['0']!.fogo).toEqual([]);
  });
  it('Morte vinda do céu destrói só Mecha de nível menor, 1 vez por combate', () => {
    const p = duelo([com(A(), 'ceu')], tres(), [D(), unidade(mecha(5), piloto(1)), unidade(mecha(4), piloto(1, 'x'))], [fogo(4)]);
    expect(especiais(p.G, p.G.combate!, 'ataque')[0]!.alvos).toEqual(['u-m5', 'u-m4']);
    expect(p.jogar('0', 'usarHabilidade', 'ceu', 'u-m6', 'u-m7', ['f10'])).toBe(false);
    expect(p.jogar('0', 'usarHabilidade', 'ceu', 'u-m6', 'u-m5', ['f10'])).toBe(true);
    p.jogar('1', 'passarFogo');
    expect(p.jogar('0', 'usarHabilidade', 'ceu', 'u-m6', 'u-m4', ['f1'])).toBe(false);
  });
  it('Ataque mortal elimina o Piloto, e o Mecha fica com quem vence', () => {
    const p = duelo([com(A(), 'mortal')], tres(), [com(D(), 'experiencia'), unidade(mecha(1, 'z'), piloto(1, 'pz'))], [fogo(4)]);
    expect(p.jogar('0', 'usarHabilidade', 'mortal', 'u-m6', 'u-m7', ids)).toBe(true);
    expect(p.G.pilhas.piloto.descarte.map((x) => x.id)).toContain('p2');
    expect(p.G.pilhas.ranking.descarte).toHaveLength(1);
    expect(p.G.combate!.unidades.defesa.map((u) => u.id)).toEqual(['u-z']);
    p.jogar('1', 'passarFogo'); // o ataque ficou sem cartas e passa sozinho
    expect(p.G.ultimoCombate).toMatchObject({ forcaAtaque: 15, forcaDefesa: 13, conquistado: true });
    expect(p.G.jogadores['0']!.base.map((u) => u.id).sort()).toEqual(['u-m6', 'u-m7']);
  });
});

describe('Planejamento', () => {
  it('compra 1 carta no início do combate', () => {
    const p = duelo([com(A(), 'planejamento')], [fogo(1)], [D()], [fogo(4)]);
    expect(p.G.jogadores['0']!.fogo).toHaveLength(2);
  });
});

describe('promoção', () => {
  const forte = () => [unidade(mecha(9), piloto(9)), unidade(mecha(8), piloto(8))];
  it('o vencedor saca 2 cartas, escolhe 1 e o Piloto; a outra volta ao topo do deck', () => {
    const p = duelo(forte(), [fogo(1), fogo(2)], [D()], [fogo(4)]);
    const [primeira, segunda] = p.G.pilhas.ranking.deck.map((r) => r.id);
    p.jogar('0', 'passarFogo');
    p.jogar('1', 'passarFogo');
    expect(p.etapa).toBe('promocao');
    expect(p.visaoDe('1').promocao!.cartas).toEqual([null, null]);
    expect(p.jogar('0', 'promoverPiloto', 'u-m7', segunda)).toBe(false);
    expect(p.jogar('0', 'promoverPiloto', 'u-m8', 'outra')).toBe(false);
    expect(p.jogar('0', 'promoverPiloto', 'u-m8', segunda)).toBe(true);
    expect(p.G.jogadores['0']!.base.find((u) => u.id === 'u-m8')!.piloto!.ranking.map((r) => r.id)).toEqual([segunda]);
    expect(p.G.pilhas.ranking.deck[0]!.id).toBe(primeira);
    expect(p.G.pilhas.ranking.deck).toHaveLength(19);
    expect(p.etapa).toBe('reagrupamento');
  });
  it('a defesa vencedora também promove, e a vez volta ao atacante', () => {
    const p = duelo([unidade(mecha(2), piloto(1))], [fogo(1)], forte(), [fogo(4)]);
    p.jogar('1', 'passarFogo');
    p.jogar('0', 'passarFogo');
    expect([p.etapa, p.ator]).toEqual(['promocao', '1']);
    p.jogar('1', 'promoverPiloto', 'u-m9', p.G.promocao!.cartas[0]!.id);
    expect([p.etapa, p.ator]).toEqual(['reagrupamento', '0']);
  });
});
