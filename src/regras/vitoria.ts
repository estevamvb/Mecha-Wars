import { IMPERIO, REGRAS } from './config';
import type { Estado, FimDeJogo, Jogador } from './tipos';

/** Só estas geram Recursos na Fase de Recursos. */
export const estrelasDosTerritorios = (jogador: Jogador): number =>
  jogador.territorios.reduce((total, t) => total + t.carta.estrelas, 0);

/** Estrelas douradas: territórios, Missões, Conquistas e Vitórias de Combate (1 cada). */
export const estrelas = (jogador: Jogador): number =>
  estrelasDosTerritorios(jogador) + jogador.conquistas.length + jogador.vitoriasDeCombate +
  jogador.missoes.reduce((total, m) => total + m.estrelas, 0);

/** Estrelas prateadas: 1 por carta de Mecha, Piloto, Recurso e Poder de Fogo. */
export const prateadas = (jogador: Jogador): number =>
  jogador.base.reduce((total, u) => total + (u.mecha ? 1 : 0) + (u.piloto ? 1 : 0), 0) +
  jogador.recursos.length + jogador.fogo.length;

/** Soma de um jogador ou, contra o Império, do grupo inteiro. */
export function placar(lado: Jogador[]) {
  const total = (medir: (j: Jogador) => number) => lado.reduce((soma, j) => soma + medir(j), 0);
  const douradas = total(estrelas);
  return {
    estrelas: douradas,
    /** A cada 10 prateadas, 1 ponto a mais na comparação final. */
    pontos: douradas + Math.floor(total(prateadas) / REGRAS.prateadasPorPonto),
    territorios: total((j) => j.territorios.length),
  };
}

export const humanos = (G: Estado): Jogador[] => Object.values(G.jogadores).filter((j) => j.id !== IMPERIO);

/** Verificação de Vitória, no fim do Reagrupamento. */
export function verificarVitoria(G: Estado): FimDeJogo | null {
  const lados = G.imperio
    ? [humanos(G), [G.jogadores[IMPERIO]!]]
    : Object.values(G.jogadores).map((j) => [j]);
  const placares = lados.map((lado) => ({ ids: lado.map((j) => j.id), ...placar(lado) }));
  const chegaram = placares.filter((p) => p.estrelas >= REGRAS.estrelasParaVencer);
  if (chegaram.length === 0 && G.independentes.length > 0) return null;

  // Contra o Império, vence quem chega primeiro às 8 estrelas. Entre Facções, compara os pontos.
  const disputa = G.imperio && chegaram.length > 0 ? chegaram : placares;
  // Desempate: mais territórios; persistindo, vitória compartilhada.
  const maxPontos = Math.max(...disputa.map((p) => p.pontos));
  const lideres = disputa.filter((p) => p.pontos === maxPontos);
  const maxTerritorios = Math.max(...lideres.map((p) => p.territorios));
  return {
    motivo: chegaram.length > 0 ? 'estrelas' : 'territorios',
    vencedores: lideres.filter((p) => p.territorios === maxTerritorios).flatMap((p) => p.ids),
  };
}
