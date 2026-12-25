import type { Arma, Cor, Fogo, Mecha, Piloto, Recurso, Territorio } from '../regras/tipos';

/**
 * CARTAS PROVISÓRIAS.
 *
 * O manual v1.0 não traz a lista de cartas. Quantidades, níveis, ícones e
 * estrelas abaixo existem só para testar as regras. Para usar o baralho real,
 * troque o conteúdo deste arquivo; nenhum outro precisa mudar.
 */
export const CARTAS_PROVISORIAS = true;

const ARMAS: Arma[] = ['balistica', 'energia', 'missil'];
const NIVEIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const COPIAS = ['A', 'B', 'C', 'D'];

const arma = (indice: number): Arma => ARMAS[indice % ARMAS.length]!;

export const criarMechas = (): Mecha[] =>
  NIVEIS.flatMap((nivel) =>
    COPIAS.map((copia, i) => ({
      tipo: 'mecha' as const,
      id: `mecha-${nivel}${copia}`,
      nome: `Mecha ${nivel}${copia}`,
      nivel,
      // Mechas pesados carregam dois tipos de arma.
      armas: nivel >= 6 ? [arma(nivel + i), arma(nivel + i + 1)] : [arma(nivel + i)],
    })),
  );

export const criarPilotos = (): Piloto[] =>
  NIVEIS.flatMap((nivel) =>
    COPIAS.map((copia, i) => ({
      tipo: 'piloto' as const,
      id: `piloto-${nivel}${copia}`,
      nome: `Piloto ${nivel}${copia}`,
      nivel,
      especialidade: arma(nivel + i),
    })),
  );

export const criarFogo = (): Fogo[] =>
  NIVEIS.flatMap((nivel) =>
    COPIAS.map((copia) => ({ tipo: 'fogo' as const, id: `fogo-${nivel}${copia}`, nivel })),
  );

export const criarRecursos = (): Recurso[] =>
  NIVEIS.flatMap((valor) =>
    COPIAS.map((copia) => ({ tipo: 'recurso' as const, id: `recurso-${valor}${copia}`, valor })),
  );

const CORES: { cor: Cor; nome: string }[] = [
  { cor: 'vermelho', nome: 'Setor Vermelho' },
  { cor: 'azul', nome: 'Setor Azul' },
  { cor: 'verde', nome: 'Setor Verde' },
  { cor: 'amarelo', nome: 'Setor Amarelo' },
];

/** Uma cor por jogador: 2 jogadores usam 6 territórios; 3 usam 9; 4 usam 12. */
export const criarTerritorios = (numJogadores: number): Territorio[] =>
  CORES.slice(0, numJogadores).flatMap(({ cor, nome }) =>
    [1, 2, 3].map((estrelas) => ({
      id: `${cor}-${estrelas}`,
      nome: `${nome} ${estrelas}`,
      cor,
      nivel: estrelas * 2 + 1,
      estrelas,
    })),
  );
