import { describe, expect, it } from 'vitest';
import type { Estado } from '../src/regras/tipos';
import { partida } from './apoio';
import { jogarUmaVez, sorteio } from './robo';

/** Ids de todas as cartas do jogo, onde quer que estejam. */
function todasAsCartas(G: Estado): string[] {
  const unidades = [
    ...Object.values(G.jogadores).flatMap((j) => j.base),
    ...G.atacantes,
    ...(G.combate ? [...G.combate.unidades.ataque, ...G.combate.unidades.defesa, ...G.combate.capturados] : []),
  ];
  return [
    ...Object.values(G.pilhas).flatMap((p) => [...p.deck, ...p.descarte]),
    ...Object.values(G.mercado).flat(),
    ...unidades.flatMap((u) => [u.mecha, u.piloto, ...(u.piloto?.ranking ?? []), ...u.danos, ...u.melhorias]),
    ...Object.values(G.jogadores).flatMap((j) => [
      ...j.recursos, ...j.fogo, ...j.missoes, ...j.territorios.map((t) => t.carta)]),
    ...G.independentes,
    G.missao,
    G.combate?.missao ?? null,
    G.combate?.disparo?.carta ?? null,
    ...(G.promocao?.cartas ?? []),
    G.revide?.carta ?? null,
    ...(G.investimento ?? []),
    ...(G.combate?.fogoNaMesa.ataque ?? []),
    ...(G.combate?.fogoNaMesa.defesa ?? []),
  ].filter((c) => c !== null).map((c) => c.id).sort();
}

describe('partidas completas entre robôs', () => {
  for (const [jogadores, imperio] of [[2, false], [3, false], [4, false], [1, true], [2, true], [4, true]] as const) {
    const modo = `${jogadores} ${imperio ? 'contra o Império' : 'jogadores'}`;
    it(`${modo}: chega ao fim sem perder nem duplicar cartas`, () => {
      let vitoriasDoImperio = 0;
      const turnos: number[] = [];
      for (let semente = 1; semente <= 12; semente++) {
        const p = partida(jogadores, `s${semente}`, undefined, imperio);
        const rnd = sorteio(semente);
        const inicio = todasAsCartas(p.G);
        let passos = 0;
        while (!p.ctx.gameover) {
          const onde = `semente ${semente}, passo ${passos}, etapa ${p.etapa}`;
          expect(jogarUmaVez(p, rnd), `jogada recusada: ${onde}`).toBe(true);
          expect(todasAsCartas(p.G), onde).toEqual(inicio);
          const ids = Object.values(p.G.jogadores).flatMap((j) => j.base.map((u) => u.id));
          expect(new Set(ids).size, `unidade repetida: ${onde}`).toBe(ids.length);
          expect(++passos, `partida sem fim: ${onde}`).toBeLessThan(6000);
        }
        if (p.ctx.gameover.vencedores.includes('imperio')) vitoriasDoImperio += 1;
        turnos.push(p.ctx.turn - jogadores);
      }
      console.log(`${modo}, turnos por partida:`, turnos.join(', '), imperio ? `(Império venceu ${vitoriasDoImperio})` : '');
    }, 60_000);
  }
});
