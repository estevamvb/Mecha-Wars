import type {
  Arma, Cor, Embaralhar, Fogo, Mecha, Piloto, Recurso, Territorio,
} from '../regras/tipos';

/** Baralho do Protótipo 1.0, transcrito das artes das cartas. */

const NIVEIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const COPIAS = ['a', 'b', 'c', 'd'];

/** 10 modelos, 4 cópias de cada. */
const MECHAS: [nivel: number, nome: string, armas: Arma[]][] = [
  [1, 'Barricade', ['impacto', 'explosao']],
  [2, 'Vanguard', ['metralhadora', 'municao']],
  [3, 'Echo Runner', ['meteoro', 'misseis']],
  [4, 'Helion', ['metralhadora', 'misseis']],
  [5, 'Tempest', ['meteoro', 'lanca']],
  [6, 'Nexus', ['labareda', 'lanca']],
  [7, 'Thunderstrike', ['municao', 'impacto', 'explosao']],
  [8, 'Aegis', ['municao', 'labareda', 'explosao']],
  [9, 'Havoc', ['meteoro', 'labareda', 'misseis']],
  [10, 'Titan', ['impacto', 'metralhadora', 'lanca']],
];

/** 40 pilotos únicos, 4 por nível. */
const PILOTOS: [nivel: number, nome: string, especialidade: Arma][] = [
  [1, 'Ares Valcor', 'meteoro'],
  [1, 'Elara Noctis', 'lanca'],
  [1, 'Vanya Skell', 'explosao'],
  [1, 'Xara Pulse', 'canhao'],
  [2, 'Corin Ashar', 'canhao'],
  [2, 'Kael Orion', 'impacto'],
  [2, 'Solas Verne', 'labareda'],
  [2, 'Varis Null', 'impacto'],
  [3, 'Iskra Vaelen', 'explosao'],
  [3, 'Lyra Vanthex', 'lanca'],
  [3, 'Selene Kaor', 'canhao'],
  [3, 'Thalia Vorn', 'metralhadora'],
  [4, 'Hax Rourke', 'meteoro'],
  [4, 'Malek Ashen', 'explosao'],
  [4, 'Nyx Ardent', 'impacto'],
  [4, 'Rhys Calder', 'labareda'],
  [5, 'Mirael Ionis', 'metralhadora'],
  [5, 'Nyxel Chrome', 'metralhadora'],
  [5, 'Seris Moonflare', 'lanca'],
  [5, 'Yara Quillon', 'canhao'],
  [6, 'Cael Drayke', 'misseis'],
  [6, 'Eryx Lumin', 'misseis'],
  [6, 'Jax Vorren', 'lanca'],
  [6, 'Kaiden Rift', 'meteoro'],
  [7, 'Kira Ashlock', 'impacto'],
  [7, 'Mira Volantis', 'misseis'],
  [7, 'Nyra Solenne', 'metralhadora'],
  [7, 'Sable Rynn', 'labareda'],
  [8, 'Auron Skye', 'misseis'],
  [8, 'Juno Arcblade', 'meteoro'],
  [8, 'Valen Torque', 'canhao'],
  [8, 'Vexa Talon', 'lanca'],
  [9, 'Astra Virell', 'meteoro'],
  [9, 'Elyon Stratos', 'explosao'],
  [9, 'Nyara Fluxion', 'metralhadora'],
  [9, 'Shael Nightcore', 'labareda'],
  [10, 'Ciro Valenox', 'misseis'],
  [10, 'Darius Nova', 'labareda'],
  [10, 'Joren Blackstar', 'explosao'],
  [10, 'Tyrus Falken', 'impacto'],
];

export const criarMechas = (): Mecha[] =>
  MECHAS.flatMap(([nivel, nome, armas]) =>
    COPIAS.map((copia) => ({
      tipo: 'mecha' as const, id: `mecha-${nivel}${copia}`, imagem: `mecha-${nivel}`, nome, nivel, armas,
    })),
  );

export const criarPilotos = (): Piloto[] =>
  PILOTOS.map(([nivel, nome, especialidade]) => {
    const id = `piloto-${nivel}-${nome.toLowerCase().replace(' ', '-')}`;
    return { tipo: 'piloto' as const, id, imagem: id, nome, nivel, especialidade, ranking: [] };
  });

export const criarFogo = (): Fogo[] =>
  NIVEIS.flatMap((nivel) =>
    COPIAS.map((copia) => ({
      tipo: 'fogo' as const, id: `fogo-${nivel}${copia}`, imagem: `fogo-${nivel}`, nivel,
    })),
  );

export const criarRecursos = (): Recurso[] =>
  NIVEIS.flatMap((valor) =>
    COPIAS.map((copia) => ({
      tipo: 'recurso' as const, id: `recurso-${valor}${copia}`, imagem: `recurso-${valor}`, valor,
    })),
  );

/**
 * Cores disponíveis para sorteio. O baralho tem também 3 territórios roxos, mas o manual
 * prevê no máximo 4 filas e nenhuma Conquista cita o roxo. Para incluí-lo, acrescente
 * `roxo: 'Roxo'`.
 */
const CORES: Partial<Record<Cor, string>> = {
  vermelho: 'Vermelho', amarelo: 'Amarelo', azul: 'Azul', verde: 'Verde',
};

/** Uma cor por jogador, sorteada: 2 jogadores usam 6 territórios; 3 usam 9; 4 usam 12. */
export const criarTerritorios = (numJogadores: number, embaralhar: Embaralhar): Territorio[] =>
  embaralhar(Object.keys(CORES) as Cor[]).slice(0, numJogadores).flatMap((cor) =>
    [1, 2, 3].map((estrelas) => {
      const nivel = 10 + estrelas;
      const id = `territorio-${cor}-${nivel}`;
      return { id, imagem: id, nome: `Território ${CORES[cor]} ${nivel}`, cor, nivel, estrelas };
    }),
  );
