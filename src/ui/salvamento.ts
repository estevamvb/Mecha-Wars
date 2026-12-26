/** Lembra a partida em andamento neste navegador. */
export interface PartidaSalva {
  id: string;
  jogadores: number;
  /** Modos solo e cooperativo. */
  imperio: boolean;
}

/** Aumente ao mudar as cartas ou o formato do estado: partidas antigas deixam de ser oferecidas. */
const VERSAO = 7;
const CHAVE = `mecha-wars:partida:v${VERSAO}`;

/** O armazenamento pode estar bloqueado (janela anônima, página embutida). */
export const temArmazenamento = (): boolean => {
  try {
    localStorage.setItem('mecha-wars:teste', '1');
    localStorage.removeItem('mecha-wars:teste');
    return true;
  } catch {
    return false;
  }
};

export function lerPartida(): PartidaSalva | null {
  try {
    const salva = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as PartidaSalva | null;
    const minimo = salva?.imperio ? 1 : 2;
    return salva && typeof salva.id === 'string' && Number.isInteger(salva.jogadores) &&
      salva.jogadores >= minimo && salva.jogadores <= 4 ? salva : null;
  } catch {
    return null;
  }
}

export const chaveDaPartida = (id: string): string => `mecha-wars:${id}`;

export function apagarPartida(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('mecha-wars:'))
      .forEach((k) => localStorage.removeItem(k));
  } catch { /* sem armazenamento, não há o que apagar */ }
}

export function criarPartida(jogadores: number, imperio: boolean): PartidaSalva {
  apagarPartida();
  const nova = { id: Date.now().toString(36), jogadores, imperio };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(nova));
  } catch { /* a partida segue só na memória */ }
  return nova;
}
