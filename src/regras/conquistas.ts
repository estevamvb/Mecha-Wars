import { contraFaccao } from './combate';
import type { Combate, Conquista, Cor, Estado, Jogador, JogadorId } from './tipos';
import { mesmaArma } from './unidades';

/** O que um jogador fez no combate que acabou de terminar. */
export interface Feito {
  jogador: JogadorId;
  venceu: boolean;
  tomouDeRival: boolean;
  /** Níveis de todos os Mechas e Pilotos que entraram no combate, dos dois lados. */
  mechasPresentes: number[];
  pilotosPresentes: number[];
  mechasDestruidos: number[];
  pilotosEliminados: number[];
  fogoUsado: number;
  /** Pilotos atacantes com Especialidade no próprio Mecha. */
  especialistasNoAtaque: number;
}

const total = (niveis: number[]) => niveis.reduce((a, b) => a + b, 0);
const mechas = (j: Jogador) => j.base.flatMap((u) => u.mecha ?? []);
const pilotos = (j: Jogador) => j.base.flatMap((u) => u.piloto ?? []);
const tem3DaCor = (cor: Cor) => (j: Jogador) =>
  j.territorios.filter((t) => t.carta.cor === cor).length >= 3;

/** Conquistas que dependem do que o jogador possui na mesa. */
const POR_POSSE: Record<number, (j: Jogador) => boolean> = {
  1: tem3DaCor('vermelho'),
  2: tem3DaCor('amarelo'),
  3: tem3DaCor('azul'),
  4: tem3DaCor('verde'),
  5: (j) => new Set(j.territorios.map((t) => t.carta.cor)).size >= 3,
  11: (j) => mechas(j).some((m) => mechas(j).filter((x) => x.nivel === m.nivel).length >= 4),
  12: (j) => pilotos(j).filter((p) => p.nivel >= 8).length >= 4,
  13: (j) => {
    const armas = mechas(j).flatMap((m) => m.armas);
    return armas.filter((a, i) => armas.findIndex((b) => mesmaArma(a, b)) === i).length >= 8;
  },
  15: (j) => j.territorios.filter((t) => t.carta.estrelas >= 2).length >= 2,
  16: (j) => j.base.filter((u) => u.mecha && u.melhorias.length > 0).length >= 4,
  17: (j) => pilotos(j).reduce((total, p) => total + p.ranking.length, 0) >= 3,
};

/** Conquistas que dependem do combate recém-encerrado. */
const POR_COMBATE: Record<number, (f: Feito) => boolean> = {
  6: (f) => f.pilotosEliminados.some((n) => n >= 8),
  7: (f) => f.mechasDestruidos.some((n) => n >= 8),
  8: (f) => f.mechasDestruidos.length >= 2,
  9: (f) => f.venceu && f.mechasPresentes.includes(10),
  10: (f) => f.venceu && f.pilotosPresentes.includes(10),
  14: (f) => f.tomouDeRival,
  18: (f) => f.fogoUsado >= 30,
  19: (f) => f.especialistasNoAtaque >= 4,
  20: (f) => total(f.mechasDestruidos) + total(f.pilotosEliminados) >= 30,
};

export const cumpriu = (carta: Conquista, jogador: Jogador, feito: Feito | undefined): boolean =>
  POR_POSSE[carta.numero]?.(jogador) || (feito ? POR_COMBATE[carta.numero]?.(feito) : false) || false;

/**
 * Feitos de cada lado. Quem só controla a defesa de um território independente ou de uma Missão não acumula
 * feitos: as unidades e as cartas não são dele.
 */
export function feitosDoCombate(c: Combate, conquistado: boolean): Feito[] {
  const comuns = { mechasPresentes: c.presentes.mechas, pilotosPresentes: c.presentes.pilotos };
  const ataque: Feito = {
    ...comuns, ...c.feitos.ataque,
    jogador: c.jogadores.ataque,
    venceu: conquistado,
    tomouDeRival: conquistado && contraFaccao(c),
    especialistasNoAtaque: c.especialistasNoAtaque,
  };
  if (!contraFaccao(c)) return [ataque];
  return [ataque, {
    ...comuns, ...c.feitos.defesa,
    jogador: c.jogadores.defesa,
    venceu: !conquistado,
    tomouDeRival: false,
    especialistasNoAtaque: 0,
  }];
}

/**
 * Entrega as Conquistas cumpridas. `ordem` começa pelo jogador da vez, que tem prioridade
 * se dois cumprirem a mesma Conquista comum ao mesmo tempo.
 */
export function entregarConquistas(
  G: Estado, ordem: JogadorId[], feitos: Feito[] = [],
): { jogador: JogadorId; conquista: Conquista }[] {
  const entregues: { jogador: JogadorId; conquista: Conquista }[] = [];
  for (const id of ordem) {
    const jogador = G.jogadores[id]!;
    const feito = feitos.find((f) => f.jogador === id);
    const { secreta } = jogador;
    const cumpridas = G.conquistas.filter((c) => cumpriu(c, jogador, feito));
    G.conquistas = G.conquistas.filter((c) => !cumpridas.includes(c));
    if (secreta && secreta !== 'oculta' && cumpriu(secreta, jogador, feito)) {
      cumpridas.push(secreta);
      jogador.secreta = null;
    }
    jogador.conquistas.push(...cumpridas);
    entregues.push(...cumpridas.map((conquista) => ({ jogador: id, conquista })));
  }
  return entregues;
}
