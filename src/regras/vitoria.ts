import { REGRAS } from './config';
import type { Estado, FimDeJogo, Jogador } from './tipos';

/** Só estas geram Recursos na Fase de Recursos. */
export const estrelasDosTerritorios = (jogador: Jogador): number =>
  jogador.territorios.reduce((total, t) => total + t.carta.estrelas, 0);

/** Total para a vitória: territórios, Missões e Conquistas (1 estrela cada). */
export const estrelas = (jogador: Jogador): number =>
  estrelasDosTerritorios(jogador) + jogador.conquistas.length +
  jogador.missoes.reduce((total, m) => total + m.estrelas, 0);

/** Verificação de Vitória, no fim do Reagrupamento. */
export function verificarVitoria(G: Estado): FimDeJogo | null {
  const todos = Object.values(G.jogadores);
  const porEstrelas = todos.some((j) => estrelas(j) >= REGRAS.estrelasParaVencer);
  if (!porEstrelas && G.independentes.length > 0) return null;

  // Desempate provisório: mais territórios; persistindo, vitória compartilhada.
  const maxEstrelas = Math.max(...todos.map(estrelas));
  const lideres = todos.filter((j) => estrelas(j) === maxEstrelas);
  const maxTerritorios = Math.max(...lideres.map((j) => j.territorios.length));
  return {
    motivo: porEstrelas ? 'estrelas' : 'territorios',
    vencedores: lideres.filter((j) => j.territorios.length === maxTerritorios).map((j) => j.id),
  };
}
