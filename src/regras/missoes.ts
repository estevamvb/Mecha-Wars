import { comprar, descartarPiloto } from './pilhas';
import type { Embaralhar, Estado, Fogo, Mecha, Missao, Piloto, Unidade } from './tipos';
import { unidadeDeMecha } from './unidades';

/** Revela a próxima Missão e separa o Acervo dela, embaralhado e com a face para baixo. */
export function novaMissao(G: Estado, embaralhar: Embaralhar): void {
  const carta = comprar(G.pilhas.missao, 1, embaralhar)[0];
  if (!carta) {
    G.missao = null;
    return;
  }
  const cartas = [
    ...comprar(G.pilhas.mecha, carta.unidades, embaralhar),
    ...comprar(G.pilhas.piloto, carta.unidades, embaralhar),
    ...comprar(G.pilhas.fogo, carta.fogo, embaralhar),
  ];
  G.missao = { carta, acervo: embaralhar(cartas).map((c) => ({ carta: c, revelada: false })) };
  G.registro.push(`Nova Missão: ${carta.nome}.`);
}

/** Passo Missão da Preparação: revela 1 carta ou, se todas já estiverem abertas, troca a Missão. */
export function avancarMissao(G: Estado, embaralhar: Embaralhar): void {
  const oculta = G.missao?.acervo.find((c) => !c.revelada);
  if (oculta) {
    oculta.revelada = true;
    return;
  }
  if (G.missao) {
    G.registro.push(`Ninguém tentou a Missão ${G.missao.carta.nome}; ela foi descartada.`);
    G.pilhas.missao.descarte.push(G.missao.carta);
    const { unidades, fogo } = formarDefensores(G);
    for (const u of unidades) {
      G.pilhas.mecha.descarte.push(u.mecha!);
      if (u.piloto) descartarPiloto(G.pilhas, u.piloto);
    }
    G.pilhas.fogo.descarte.push(...fogo);
  }
  novaMissao(G, embaralhar);
}

/**
 * Forma os pares do Acervo como no ataque a um território independente: o primeiro Mecha com o
 * primeiro Piloto, e assim por diante.
 */
export function formarDefensores(G: Estado): { unidades: Unidade[]; fogo: Fogo[] } {
  const cartas = G.missao!.acervo.map((c) => c.carta!);
  const mechas = cartas.filter((c): c is Mecha => c.tipo === 'mecha');
  const pilotos = cartas.filter((c): c is Piloto => c.tipo === 'piloto');
  // Só sobram Pilotos se o deck de Mechas tiver se esgotado.
  for (const p of pilotos.slice(mechas.length)) descartarPiloto(G.pilhas, p);
  return {
    unidades: mechas.map((mecha, i) => ({ ...unidadeDeMecha(mecha), piloto: pilotos[i] ?? null, destacada: true })),
    fogo: cartas.filter((c): c is Fogo => c.tipo === 'fogo'),
  };
}

export const atendeRequisito = (m: Missao, u: Unidade): boolean =>
  u.mecha !== null && u.mecha.nivel <= (m.nivelMax ?? Infinity) && u.mecha.nivel >= (m.nivelMin ?? 0);

/** Requisitos da carta: nível de cada Mecha e quantidade enviada. */
export const podeInvestir = (m: Missao, unidades: Unidade[]): boolean =>
  unidades.length > 0 && unidades.length <= (m.maxMechas ?? Infinity) && unidades.every((u) => atendeRequisito(m, u));
