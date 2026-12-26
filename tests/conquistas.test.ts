import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { criarConquistas } from '../src/dados/conquistas';
import { criarMechas, criarTerritorios } from '../src/dados/cartas';
import { criarRanking } from '../src/dados/ranking';
import { criarMelhorias } from '../src/dados/melhorias';
import { cumpriu, entregarConquistas, type Feito } from '../src/regras/conquistas';
import type { Conquista, Cor, Estado, Jogador } from '../src/regras/tipos';
import { estrelas } from '../src/regras/vitoria';
import { fogo, mecha, partida, piloto, unidade } from './apoio';

const CORES: Cor[] = ['vermelho', 'amarelo', 'azul', 'verde'];
const carta = (numero: number): Conquista => ({ id: `conquista-${numero}`, imagem: '', numero, texto: '' });
const jogador = (dados: Partial<Jogador> = {}): Jogador => ({
  id: '0', base: [], recursos: [], fogo: [], territorios: [], missoes: [], vitoriasDeCombate: 0, conquistas: [], secreta: null, ...dados });
const feito = (dados: Partial<Feito> = {}): Feito => ({
  jogador: '0', venceu: false, tomouDeRival: false, mechasPresentes: [], pilotosPresentes: [],
  mechasDestruidos: [], pilotosEliminados: [], fogoUsado: 0, especialistasNoAtaque: 0, ...dados });
const posse = (...ids: string[]) => jogador({
  territorios: criarTerritorios(4, (x) => x).filter((t) => ids.includes(`${t.cor}-${t.estrelas}`))
    .map((t) => ({ carta: t, protecao: 0 })) });
const comMechas = (...ms: ReturnType<typeof mecha>[]) => jogador({ base: ms.map((m) => unidade(m, null)) });

const comMelhorias = (...n: number[]) => jogador({ base: n.map((k, i) => ({
  ...unidade(mecha(1, `m${i}`), null), melhorias: criarMelhorias().slice(0, k) })) });

const comRanking = (...quantos: number[]) => jogador({ base: quantos.map((n, i) =>
  unidade(null, { ...piloto(1, `p${i}`), ranking: criarRanking().slice(0, n) })) });

describe('deck de Conquistas', () => {
  it('remove cartas para mais jogadores e cores ausentes', () => {
    const duas = criarConquistas(2, ['azul', 'verde']).map((c) => c.numero);
    expect(duas).toEqual([3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(criarConquistas(4, CORES)).toHaveLength(20);
  });
  it('toda Conquista tem imagem', () => {
    for (const c of criarConquistas(4, CORES)) expect(existsSync(`public/cartas/${c.imagem}.webp`)).toBe(true);
  });
});

describe('condições', () => {
  const real = (nome: string) => criarMechas().find((m) => m.nome === nome)!;
  // [número, cumpre, quase cumpre]
  const casos: [number, [Jogador, Feito?], [Jogador, Feito?]][] = [
    ...CORES.map((cor, i): [number, [Jogador], [Jogador]] =>
      [i + 1, [posse(`${cor}-1`, `${cor}-2`, `${cor}-3`)], [posse(`${cor}-1`, `${cor}-2`)]]),
    [5, [posse('azul-1', 'verde-1', 'vermelho-1')], [posse('azul-1', 'azul-2', 'verde-1')]],
    [6, [jogador(), feito({ pilotosEliminados: [8] })], [jogador(), feito({ pilotosEliminados: [7] })]],
    [7, [jogador(), feito({ mechasDestruidos: [8] })], [jogador(), feito({ mechasDestruidos: [7] })]],
    [8, [jogador(), feito({ mechasDestruidos: [1, 1] })], [jogador(), feito({ mechasDestruidos: [9] })]],
    [9, [jogador(), feito({ venceu: true, mechasPresentes: [10] })], [jogador(), feito({ mechasPresentes: [10] })]],
    [10, [jogador(), feito({ venceu: true, pilotosPresentes: [10] })], [jogador(), feito({ venceu: true, pilotosPresentes: [9] })]],
    [11, [comMechas(mecha(3, 'a'), mecha(3, 'b'), mecha(3, 'c'), mecha(3, 'd'))], [comMechas(mecha(3, 'a'), mecha(3, 'b'), mecha(3, 'c'), mecha(4, 'd'))]],
    [12, [jogador({ base: [8, 8, 9, 10].map((n, i) => unidade(null, piloto(n, `p${i}`))) })],
      [jogador({ base: [7, 8, 9, 10].map((n, i) => unidade(null, piloto(n, `p${i}`))) })]],
    [13, [comMechas(real('Titan'), real('Aegis'), real('Echo Runner'))], [comMechas(real('Titan'), real('Aegis'))]],
    [14, [jogador(), feito({ tomouDeRival: true })], [jogador(), feito({ venceu: true })]],
    [15, [posse('azul-2', 'verde-3')], [posse('azul-2', 'verde-1')]],
    [16, [comMelhorias(1, 1, 1, 1)], [comMelhorias(3, 1, 1, 0)]],
    [17, [comRanking(2, 1)], [comRanking(1, 1)]],
    [18, [jogador(), feito({ fogoUsado: 30 })], [jogador(), feito({ fogoUsado: 29 })]],
    [19, [jogador(), feito({ especialistasNoAtaque: 4 })], [jogador(), feito({ especialistasNoAtaque: 3 })]],
    [20, [jogador(), feito({ mechasDestruidos: [10, 10], pilotosEliminados: [10] })],
      [jogador(), feito({ mechasDestruidos: [10, 10], pilotosEliminados: [9] })]],
  ];
  it.each(casos)('Conquista %i', (n, sim, quase) => {
    expect(cumpriu(carta(n), sim[0], sim[1])).toBe(true);
    expect(cumpriu(carta(n), quase[0], quase[1])).toBe(false);
  });
  it('cobre todas as cartas do deck', () => {
    expect(casos.map(([n]) => n)).toEqual(criarConquistas(4, CORES).map((c) => c.numero));
  });
});

describe('entrega', () => {
  const estado = (js: Jogador[], comuns: Conquista[]) =>
    ({ jogadores: Object.fromEntries(js.map((j) => [j.id, j])), conquistas: comuns }) as unknown as Estado;

  it('o jogador da vez tem prioridade na Conquista comum, que sai da mesa', () => {
    const a = { ...posse('azul-2', 'azul-3'), id: '0' };
    const b = { ...posse('verde-2', 'verde-3'), id: '1' };
    const G = estado([a, b], [carta(15)]);
    entregarConquistas(G, ['1', '0']);
    expect([a.conquistas.length, b.conquistas.length, G.conquistas.length]).toEqual([0, 1, 0]);
  });
  it('a secreta só vale para o dono e soma 1 estrela', () => {
    const a = { ...jogador({ secreta: carta(14) }), id: '0' };
    const b = { ...posse('azul-1'), id: '1', secreta: carta(15) };
    const G = estado([a, b], []);
    entregarConquistas(G, ['0', '1'], [feito({ jogador: '1', tomouDeRival: true })]);
    expect(a.secreta).not.toBeNull();
    entregarConquistas(G, ['0', '1'], [feito({ jogador: '0', tomouDeRival: true })]);
    expect(a).toMatchObject({ secreta: null });
    expect(estrelas(a)).toBe(1);
  });
});

describe('na partida', () => {
  const NADA = { mechas: [], pilotos: [], fogo: [] };
  it.each([2, 3, 4])('%i jogadores: 1 secreta para cada e jogadores + 1 comuns, só depois da seleção', (n) => {
    const p = partida(n, 'x');
    expect(p.G.conquistas).toEqual([]);
    for (let i = n - 1; i >= 0; i--) p.jogar(String(i), 'confirmarSelecao', NADA);
    const secretas = Object.values(p.G.jogadores).map((j) => (j.secreta as Conquista).id);
    const ids = [...secretas, ...p.G.conquistas.map((c) => c.id)];
    expect(p.G.conquistas).toHaveLength(n + 1);
    expect(new Set(ids).size).toBe(2 * n + 1);
    expect(p.visaoDe('0').jogadores['1']!.secreta).toBe('oculta');
    expect(p.visaoDe('1').jogadores['1']!.secreta).toEqual(p.G.jogadores['1']!.secreta);
  });

  it('destruir unidades de um território independente conta para o atacante, não para quem o controla', () => {
    const p = partida(2, 'x', (G) => {
      G.jogadores['0']!.base = [unidade(mecha(8), piloto(6)), unidade(mecha(9), piloto(5))];
      G.jogadores['0']!.fogo = [fogo(8), fogo(1)];
      G.pilhas.mecha.deck.unshift(mecha(8, 'def'));
      G.pilhas.piloto.deck.unshift(piloto(1, 'pdef'));
      G.pilhas.fogo.deck.unshift(fogo(10, 'fdef'));
    });
    p.jogar('1', 'confirmarSelecao', NADA);
    p.jogar('0', 'confirmarSelecao', NADA);
    const alvo = p.G.independentes.find((t) => t.estrelas === 1)!;
    p.jogar('0', 'receberRecursos');
    p.jogar('0', 'reconhecer', { territorioId: alvo.id, dono: null });
    p.jogar('0', 'atacar', ['u-m8', 'u-m9']);
    p.jogar('0', 'jogarFogo', 'f8', 'u-def');
    p.jogar('1', 'jogarFogo', 'fdef', 'u-m8');
    expect(p.G.combate!.feitos).toEqual({
      ataque: { mechasDestruidos: [8], pilotosEliminados: [], fogoUsado: 8 },
      defesa: { mechasDestruidos: [8], pilotosEliminados: [], fogoUsado: 10 },
    });
    p.jogar('0', 'passarFogo');
    expect(p.G.combate).toBeNull();
    expect(p.G.jogadores['1']!.conquistas).toEqual([]);
  });
});
