import { alvosDoRevide, especiais, fogoDoLado, ladoQueAge, outroLado, podeUsar, recuperaveis } from '../src/regras/combate';
import { IMPERIO } from '../src/regras/config';
import { atendeRequisito } from '../src/regras/missoes';
import { tamanhoMao } from '../src/jogo/MechaWars';
import { ehUnidadeDeCombate, forcaUnidade, podeReceber, prontas, soma } from '../src/regras/unidades';
import type { Partida } from './apoio';

type Sorteio = () => number;

/** Gerador determinístico, para que uma falha possa ser repetida pela semente. */
export function sorteio(semente: number): Sorteio {
  let s = semente * 2654435761 >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Jogador simples: compra quando pode e ataca quando a conta parece boa. */
export function jogarUmaVez(p: Partida, rnd: Sorteio): boolean {
  const { G, ator, etapa } = p;
  const eu = G.jogadores[ator]!;
  const jogar = (move: string, ...args: unknown[]) => p.jogar(ator, move, ...args);
  const forca = (us: typeof eu.base) => us.reduce((t, u) => t + forcaUnidade(u), 0);

  const montarUnidades = (): boolean => {
    const solto = eu.base.find((u) => !u.mecha && u.piloto && !u.exposto);
    const vazio = eu.base.find((u) => u.mecha && !u.piloto);
    return Boolean(solto && vazio && jogar('anexar', solto.id, vazio.id));
  };

  switch (etapa) {
    case 'selecao': {
      const escolha = { mechas: [] as string[], pilotos: [] as string[], fogo: [] as string[] };
      let pontos = 30;
      for (let volta = 0; volta < 3; volta++) {
        for (const [linha, chave] of [['mecha', 'mechas'], ['piloto', 'pilotos'], ['fogo', 'fogo']] as const) {
          const carta = G.mercado[linha].find((c) => c && c.nivel <= pontos && !escolha[chave].includes(c.id));
          if (carta) { escolha[chave].push(carta.id); pontos -= carta.nivel; }
        }
      }
      return jogar('confirmarSelecao', escolha);
    }
    case 'preparacao':
      return montarUnidades() || jogar('receberRecursos');
    case 'acao': {
      const ataque = prontas(eu).slice(0, eu.fogo.length);
      if (ataque.length > 0) {
        const alvos = [
          ...G.independentes.map((t) => ({ territorioId: t.id, dono: null, custo: t.nivel + t.estrelas * 11 })),
          ...Object.values(G.jogadores).filter((j) => (G.imperio ? j.id === IMPERIO : j.id !== ator)).flatMap((j) =>
            j.territorios.filter((t) => t.protecao === 0).map((t) => ({
              territorioId: t.carta.id, dono: j.id, custo: t.carta.nivel + forca(prontas(j)),
            }))),
        ].filter((a) => a.custo < forca(ataque) + soma(eu.fogo) / 2 || rnd() < 0.03);
        const alvo = alvos[Math.floor(rnd() * alvos.length)];
        if (alvo && jogar('reconhecer', { territorioId: alvo.territorioId, dono: alvo.dono })) return true;
      }
      const missao = G.missao;
      if (missao) {
        const aptas = prontas(eu).filter((u) => atendeRequisito(missao, u))
          .slice(0, Math.min(eu.fogo.length, missao.maxMechas ?? Infinity));
        if (aptas.length > 0 && (forca(aptas) + soma(eu.fogo) / 2 > missao.unidades * 11 || rnd() < 0.05)) {
          return jogar('investirEmMissao', aptas.map((u) => u.id));
        }
      }
      // Compra várias cartas de uma vez, sempre a maior da linha que mais falta.
      let caixa = eu.recursos.reduce((t, r) => t + r.valor, 0);
      const tenho = {
        mecha: eu.base.filter((u) => u.mecha).length,
        piloto: eu.base.filter((u) => u.piloto).length,
        fogo: eu.fogo.length,
      };
      const chaves = { mecha: 'mechas', piloto: 'pilotos', fogo: 'fogo' } as const;
      const pedido = { mechas: [] as string[], pilotos: [] as string[], fogo: [] as string[] };
      let custo = 0;
      for (;;) {
        const opcoes = (['mecha', 'piloto', 'fogo'] as const)
          .toSorted((a, b) => tenho[a] - tenho[b])
          .map((linha) => ({ linha, carta: G.mercado[linha]
            .filter((c) => c && c.nivel <= caixa && !pedido[chaves[linha]].includes(c.id))
            .toSorted((a, b) => b!.nivel - a!.nivel)[0] }));
        const escolha = opcoes.find((o) => o.carta);
        if (!escolha) break;
        pedido[chaves[escolha.linha]].push(escolha.carta!.id);
        tenho[escolha.linha] += 1;
        custo += escolha.carta!.nivel;
        caixa -= escolha.carta!.nivel;
      }
      // Às vezes compra só a Melhoria exposta.
      const melhoria = G.mercado.melhoria.find((m) => m !== null);
      const comMecha = eu.base.filter((u) => u.mecha);
      const cofre = eu.recursos.reduce((t, r) => t + r.valor, 0);
      if (melhoria && comMecha.length > 0 && cofre >= melhoria.custo && rnd() < 0.3) {
        const alvo = comMecha[Math.floor(rnd() * comMecha.length)]!;
        return jogar('comprarNoMercado', { mechas: [], pilotos: [], fogo: [] }, eu.recursos.map((r) => r.id),
          [{ id: melhoria.id, unidadeId: alvo.id }]);
      }
      // Junta Recursos até a compra valer a pena.
      if (custo >= 12 || eu.recursos.length >= 6) {
        const pagar: string[] = [];
        for (const r of eu.recursos.toSorted((a, b) => b.valor - a.valor)) {
          if (custo > 0) { pagar.push(r.id); custo -= r.valor; }
        }
        if (pagar.length > 0) return jogar('comprarNoMercado', pedido, pagar);
      }
      return jogar('investir');
    }
    case 'investimento':
      return jogar('escolherInvestimento', G.investimento![0]!.id);
    case 'ataque':
      if (rnd() < 0.05) return jogar('recuar');
      return jogar('atacar', prontas(eu).slice(0, eu.fogo.length).map((u) => u.id));
    case 'revide': {
      const { atacante, carta } = G.revide!;
      const tiro = carta ?? eu.fogo[0]!;
      const alvo = alvosDoRevide(G, atacante, tiro)[0];
      return alvo && rnd() < 0.8 ? jogar('jogarRevide', tiro.id, alvo.id) : jogar('jogarRevide', null, null);
    }
    case 'defesa':
      return jogar('defender', rnd() < 0.2 ? [] : prontas(eu).map((u) => u.id));
    case 'combate': {
      const c = G.combate!;
      if (c.recuperacao) return rnd() < 0.7 ? jogar('recuperarFogo', recuperaveis(G, c)[0]!.id) : jogar('passarFogo');
      if (c.disparo) {
        const meuLado = ladoQueAge(c);
        if (c.disparo.alvoId === null) {
          const alvo = c.unidades[meuLado].find((u) => podeReceber(u, c.disparo!.carta))!;
          return jogar('escolherAlvo', alvo.id);
        }
        return jogar('interceptar', rnd() < 0.7 ? fogoDoLado(G, c, meuLado)[0]!.id : null);
      }
      const especial = especiais(G, c, c.vez)[0];
      if (especial && rnd() < 0.7) {
        return jogar('usarHabilidade', especial.efeito, especial.unidadeId, especial.alvos[0],
          fogoDoLado(G, c, c.vez).slice(0, especial.custo).map((f) => f.id));
      }
      const inimigos = c.unidades[outroLado(c.vez)];
      const carta = fogoDoLado(G, c, c.vez).find((f) => podeUsar(c, f) && inimigos.some((u) => podeReceber(u, f)));
      const alvos = inimigos.filter((u) => carta && podeReceber(u, carta));
      const alvo = alvos[Math.floor(rnd() * alvos.length)];
      return carta && alvo && rnd() > 0.1 ? jogar('jogarFogo', carta.id, alvo.id) : jogar('passarFogo');
    }
    case 'promocao':
      return jogar('promoverPiloto', G.promocao!.unidadeIds.at(-1), G.promocao!.cartas[0]!.id);
    case 'reagrupamento': {
      const excesso = tamanhoMao(eu) - 10;
      if (excesso > 0) return jogar('descartar', [...eu.recursos, ...eu.fogo].slice(0, excesso).map((x) => x.id));
      const ferida = eu.base.find((u) => ehUnidadeDeCombate(u) && u.danos.length > 0);
      if (ferida && rnd() < 0.5) {
        const pagar: string[] = [];
        let falta = ferida.danos[0]!.nivel;
        for (const r of eu.recursos) if (falta > 0) { pagar.push(r.id); falta -= r.valor; }
        if (falta <= 0) return jogar('reparar', [ferida.danos[0]!.id], pagar);
      }
      return jogar('encerrarTurno');
    }
    default:
      return false;
  }
}
