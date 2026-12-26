import { Client } from 'boardgame.io/client';
import type { Ctx } from 'boardgame.io';
import { criarJogo } from '../src/jogo/MechaWars';
import type { Estado, Fogo, Mecha, Piloto, Recurso, Unidade } from '../src/regras/tipos';

export const mecha = (nivel: number, id = `m${nivel}`): Mecha =>
  ({ tipo: 'mecha', id, imagem: '', nome: id, nivel, armas: ['misseis'] });
export const piloto = (nivel: number, id = `p${nivel}`, combina = false): Piloto =>
  ({ tipo: 'piloto', id, imagem: '', nome: id, nivel, especialidade: combina ? 'misseis' : 'lanca', ranking: [] });
export const fogo = (nivel: number, id = `f${nivel}`): Fogo => ({ tipo: 'fogo', id, imagem: '', nivel });
export const recurso = (valor: number, id = `r${valor}`): Recurso => ({ tipo: 'recurso', id, imagem: '', valor });
export const unidade = (m: Mecha | null, p: Piloto | null, danos: Fogo[] = []): Unidade =>
  ({ id: `u-${(m ?? p)!.id}`, mecha: m, piloto: p, danos, melhorias: [], destacada: false, exposto: false });

/** Partida sem interface, com acesso ao estado completo (sem ocultar cartas). */
export function partida(numPlayers: number, seed: string, preparar?: (G: Estado) => void, comImperio = false) {
  const MechaWars = criarJogo(comImperio);
  const game = preparar
    ? { ...MechaWars, setup: (...a: Parameters<NonNullable<typeof MechaWars.setup>>) => {
        const G = MechaWars.setup!(...a);
        // Sem Missão, os decks ficam como o teste os preparou; quem testa Missões repõe a carta.
        G.pilhas.missao.deck = [];
        preparar(G);
        return G;
      } }
    : MechaWars;
  const client = Client<Estado>({ game: { ...game, seed }, numPlayers, debug: false });
  client.start();
  const bruto = () => client.store.getState() as { G: Estado; ctx: Ctx; _stateID: number };
  return {
    get G() { return bruto().G; },
    get ctx() { return bruto().ctx; },
    get ator() {
      const { ctx } = bruto();
      return ctx.activePlayers ? Object.keys(ctx.activePlayers)[0]! : ctx.currentPlayer;
    },
    get etapa() { return bruto().ctx.activePlayers?.[this.ator] ?? bruto().ctx.phase; },
    /** Joga como `jogador` e informa se a jogada foi aceita. */
    jogar(jogador: string, move: string, ...args: unknown[]): boolean {
      const antes = bruto()._stateID;
      client.updatePlayerID(jogador);
      client.moves[move]!(...args);
      return bruto()._stateID > antes;
    },
    visaoDe(jogador: string) {
      client.updatePlayerID(jogador);
      return client.getState()!.G;
    },
  };
}
export type Partida = ReturnType<typeof partida>;
