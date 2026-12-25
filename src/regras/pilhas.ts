import type { Embaralhar, Estado, Pilha } from './tipos';

/** Garante `n` cartas no deck, reembaralhando o descarte por baixo se faltar. */
export function garantir<T>(pilha: Pilha<T>, n: number, embaralhar: Embaralhar): void {
  if (pilha.deck.length >= n || pilha.descarte.length === 0) return;
  pilha.deck.push(...embaralhar(pilha.descarte));
  pilha.descarte = [];
}

/** Compra até `n` cartas do topo (índice 0). Devolve menos se acabarem. */
export function comprar<T>(pilha: Pilha<T>, n: number, embaralhar: Embaralhar): T[] {
  garantir(pilha, n, embaralhar);
  return pilha.deck.splice(0, n);
}

export function reporMercado(G: Estado, embaralhar: Embaralhar): void {
  const repor = <T>(vagas: (T | null)[], pilha: Pilha<T>) => {
    vagas.forEach((carta, i) => {
      if (carta === null) vagas[i] = comprar(pilha, 1, embaralhar)[0] ?? null;
    });
  };
  repor(G.mercado.mecha, G.pilhas.mecha);
  repor(G.mercado.piloto, G.pilhas.piloto);
  repor(G.mercado.fogo, G.pilhas.fogo);
  repor(G.mercado.melhoria, G.pilhas.melhoria);
}
