import type { Estado, JogadorId } from '../regras/tipos';

/** Esconde o conteúdo e mantém o tamanho: a interface só pode usar `.length`. */
const ocultar = <T>(cartas: T[]): T[] => cartas.map(() => null as unknown as T);

/** Remove do estado tudo o que `jogadorId` não pode ver na mesa. */
export function visaoDoJogador(
  G: Estado, jogadorDaVez: JogadorId, jogadorId: JogadorId | null,
): Estado {
  const { pilhas } = G;
  const daVez = jogadorId === jogadorDaVez;
  return {
    ...G,
    jogadores: Object.fromEntries(
      Object.entries(G.jogadores).map(([id, j]) => [
        id,
        id === jogadorId ? j : { ...j, recursos: ocultar(j.recursos), fogo: ocultar(j.fogo),
          secreta: j.secreta && 'oculta' as const },
      ]),
    ),
    pilhas: {
      mecha: { ...pilhas.mecha, deck: ocultar(pilhas.mecha.deck) },
      piloto: { ...pilhas.piloto, deck: ocultar(pilhas.piloto.deck) },
      fogo: { ...pilhas.fogo, deck: ocultar(pilhas.fogo.deck) },
      recurso: { ...pilhas.recurso, deck: ocultar(pilhas.recurso.deck) },
      melhoria: { ...pilhas.melhoria, deck: ocultar(pilhas.melhoria.deck) },
      ranking: { ...pilhas.ranking, deck: ocultar(pilhas.ranking.deck) },
      missao: { ...pilhas.missao, deck: ocultar(pilhas.missao.deck) },
    },
    promocao: G.promocao && G.promocao.jogador !== jogadorId
      ? { ...G.promocao, cartas: ocultar(G.promocao.cartas) } : G.promocao,
    investimento: daVez ? G.investimento : null,
    reconhecimento: daVez ? G.reconhecimento : null,
  };
}
