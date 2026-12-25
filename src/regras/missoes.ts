import { comprar } from './pilhas';
import type { Embaralhar, Estado, Missao, Unidade } from './tipos';

/** Revela a próxima Missão do Acervo. Ela fica na mesa até algum jogador investir nela. */
export function novaMissao(G: Estado, embaralhar: Embaralhar): void {
  // As fracassadas voltam quando o deck acaba; as cumpridas ficam com quem venceu.
  G.missao = comprar(G.pilhas.missao, 1, embaralhar)[0] ?? null;
  if (G.missao) G.registro.push(`Nova Missão: ${G.missao.nome}.`);
}

export const atendeRequisito = (m: Missao, u: Unidade): boolean =>
  u.mecha !== null && u.mecha.nivel <= (m.nivelMax ?? Infinity) && u.mecha.nivel >= (m.nivelMin ?? 0);

/** Requisitos da carta: nível de cada Mecha e quantidade enviada. */
export const podeInvestir = (m: Missao, unidades: Unidade[]): boolean =>
  unidades.length > 0 && unidades.length <= (m.maxMechas ?? Infinity) && unidades.every((u) => atendeRequisito(m, u));
