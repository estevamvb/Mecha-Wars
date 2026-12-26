import {
  disparar, fogoDoLado, mirar, outroLado, passar, podeUsar, recuperaveis, recuperar, responder,
} from './combate';
import { IMPERIO, REGRAS } from './config';
import { comprar } from './pilhas';
import type { Alvo, Combate, Embaralhar, Estado, Fogo, Jogador, Unidade } from './tipos';
import {
  anexarPiloto, ehUnidadeDeCombate, forcaUnidade, podeReceber, prontas, unidadeDeMecha,
} from './unidades';
import { estrelas, humanos } from './vitoria';

/** O primeiro pela ordem dada; os empates saem por sorteio, e não por escolha dos jogadores. */
function primeiro<T>(itens: T[], embaralhar: Embaralhar, ...criterios: ((item: T) => number)[]): T | undefined {
  return embaralhar([...itens]).sort((a, b) => {
    for (const valor of criterios) {
      if (valor(a) !== valor(b)) return valor(b) - valor(a);
    }
    return 0;
  })[0];
}

/** Unidades prontas do Império, da maior para a menor, contando o Dano. */
export const maioresUnidades = (G: Estado, quantas: number): Unidade[] =>
  prontas(G.jogadores[IMPERIO]!).toSorted((a, b) => forcaUnidade(b) - forcaUnidade(a)).slice(0, quantas);

/** Prepara as unidades e junta Pilotos e Mechas que ficaram sem par. */
export function prepararImperio(G: Estado): void {
  const imperio = G.jogadores[IMPERIO]!;
  for (const u of imperio.base) {
    u.destacada = false;
    u.exposto = false;
  }
  for (;;) {
    const piloto = imperio.base.find((u) => !u.mecha && u.piloto);
    const mecha = imperio.base.find((u) => u.mecha && !u.piloto);
    if (!piloto || !mecha) return;
    anexarPiloto(imperio, piloto.id, mecha.id);
  }
}

export const deveAtacar = (G: Estado): boolean =>
  G.jogadores[IMPERIO]!.base.filter(ehUnidadeDeCombate).length >= REGRAS.unidadesParaAtacar;

/** O maior território do jogador com mais estrelas, depois territórios, depois unidades. */
export function alvoDoImperio(G: Estado, embaralhar: Embaralhar): Alvo | null {
  const livres = (j: Jogador) => j.territorios.filter((t) => t.protecao === 0);
  const jogador = primeiro(humanos(G).filter((j) => livres(j).length > 0), embaralhar,
    estrelas, (j) => j.territorios.length, (j) => j.base.filter(ehUnidadeDeCombate).length);
  if (!jogador) return null;
  const territorio = primeiro(livres(jogador), embaralhar, (t) => t.carta.nivel)!;
  return { territorioId: territorio.carta.id, dono: jogador.id };
}

/** Ação Mercado do Império: 1 Mecha e 1 Piloto do topo dos decks, de graça. */
export function reforcarImperio(G: Estado, embaralhar: Embaralhar): void {
  const [mecha] = comprar(G.pilhas.mecha, 1, embaralhar);
  const [piloto] = comprar(G.pilhas.piloto, 1, embaralhar);
  if (mecha) {
    G.jogadores[IMPERIO]!.base.push({ ...unidadeDeMecha(mecha), piloto: piloto ?? null });
    G.registro.push(`O Império recrutou ${mecha.nome} ${mecha.nivel}${piloto ? ` com ${piloto.nome} ${piloto.nivel}` : ''}.`);
  } else if (piloto) {
    G.pilhas.piloto.descarte.push(piloto);
  }
}

/** Reparo gratuito: remove só a maior carta de Dano. */
export function repararImperio(G: Estado): void {
  const { base } = G.jogadores[IMPERIO]!;
  const maior = base.flatMap((u) => u.danos).toSorted((a, b) => b.nivel - a.nivel)[0];
  if (!maior) return;
  for (const u of base) u.danos = u.danos.filter((f) => f !== maior);
  G.pilhas.fogo.descarte.push(maior);
  G.registro.push(`O Império reparou ${maior.nivel} de Dano.`);
}

/** Alvo dos tiros automáticos: Mecha de maior nível, Piloto de maior nível, sorteio. */
export const alvoAutomatico = (unidades: Unidade[], carta: Fogo, embaralhar: Embaralhar): Unidade | undefined =>
  primeiro(unidades.filter((u) => podeReceber(u, carta)), embaralhar,
    (u) => u.mecha?.nivel ?? 0, (u) => u.piloto?.nivel ?? 0);

/** Uma decisão do lado automático: responde, atira com a maior carta ou passa. */
export function agirSozinho(G: Estado, c: Combate, embaralhar: Embaralhar): void {
  if (c.recuperacao) {
    recuperar(G, c, recuperaveis(G, c)[0]!.id);
    return;
  }
  if (c.disparo) {
    if (c.disparo.alvoId !== null) responder(G, c, null);
    else mirar(G, c, alvoAutomatico(c.unidades[outroLado(c.vez)], c.disparo.carta, embaralhar)!.id);
    return;
  }
  const cartas = fogoDoLado(G, c, c.vez).filter((f) => podeUsar(c, f)).toSorted((a, b) => b.nivel - a.nivel);
  for (const carta of cartas) {
    const alvo = alvoAutomatico(c.unidades[outroLado(c.vez)], carta, embaralhar);
    if (alvo) {
      disparar(G, c, carta.id, alvo.id);
      return;
    }
  }
  passar(c);
}
