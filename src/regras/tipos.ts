/** Vocabulário do jogo. Os nomes seguem o manual de regras v1.0. */

export type JogadorId = string;

/** Ícones de arma das cartas. O manual não dá nomes a eles; estes descrevem o desenho. */
export type Arma =
  | 'municao' | 'labareda' | 'explosao' | 'impacto' | 'meteoro' | 'misseis' | 'metralhadora'
  | 'lanca' | 'canhao';
export type Cor = 'vermelho' | 'amarelo' | 'azul' | 'verde' | 'roxo';

export interface Mecha {
  tipo: 'mecha';
  id: string;
  /** Arquivo em public/cartas, sem a extensão. */
  imagem: string;
  nome: string;
  nivel: number;
  armas: Arma[];
}

export interface Piloto {
  tipo: 'piloto';
  id: string;
  /** Arquivo em public/cartas, sem a extensão. */
  imagem: string;
  nome: string;
  nivel: number;
  especialidade: Arma;
  /** Cartas de Ranking anexadas; acompanham o Piloto até ele ser eliminado. */
  ranking: Ranking[];
}

export type EfeitoRanking =
  | 'experiencia' | 'ofensiva' | 'defensiva' | 'manobras' | 'interceptar' | 'lideranca'
  | 'coordenado' | 'ceu' | 'mortal' | 'planejamento';

export interface Ranking {
  tipo: 'ranking';
  id: string;
  imagem: string;
  efeito: EfeitoRanking;
  nome: string;
  texto: string;
}

export interface Fogo {
  tipo: 'fogo';
  id: string;
  /** Arquivo em public/cartas, sem a extensão. */
  imagem: string;
  nivel: number;
}

export interface Recurso {
  tipo: 'recurso';
  id: string;
  /** Arquivo em public/cartas, sem a extensão. */
  imagem: string;
  valor: number;
}

export type EfeitoMelhoria =
  | 'blindagem4' | 'blindagem8' | 'armamento' | 'escudo' | 'pem' | 'cadencia' | 'alcance' | 'corpo';

export interface Melhoria {
  tipo: 'melhoria';
  id: string;
  imagem: string;
  efeito: EfeitoMelhoria;
  nome: string;
  custo: number;
  texto: string;
}

export interface Territorio {
  id: string;
  imagem: string;
  nome: string;
  cor: Cor;
  nivel: number;
  estrelas: number;
}

export interface Missao {
  id: string;
  imagem: string;
  nome: string;
  texto: string;
  /** Mechas, cada um com 1 Piloto, e cartas de Poder de Fogo que a defesa saca ao começar. */
  unidades: number;
  fogo: number;
  estrelas: number;
  nivelMax?: number;
  nivelMin?: number;
  maxMechas?: number;
  /** Interceptação: quem ataca usa no máximo 1 Poder de Fogo por Mecha enviado. */
  umaCartaPorMecha?: true;
}

export interface Conquista {
  id: string;
  imagem: string;
  numero: number;
  texto: string;
}

/**
 * Espaço da Base. Com Mecha e Piloto é uma Unidade de Combate; também
 * representa um Mecha vazio ou um Piloto sem Mecha.
 */
export interface Unidade {
  id: string;
  mecha: Mecha | null;
  piloto: Piloto | null;
  danos: Fogo[];
  /** Ficam com o Mecha até ele ser destruído. */
  melhorias: Melhoria[];
  destacada: boolean;
  /** Piloto que perdeu o Mecha: só volta a ser anexado no próximo turno do dono. */
  exposto: boolean;
}

export interface TerritorioConquistado {
  carta: Territorio;
  /** Finais de turno do dono que faltam para o território poder ser atacado. */
  protecao: number;
}

export interface Jogador {
  id: JogadorId;
  base: Unidade[];
  recursos: Recurso[];
  fogo: Fogo[];
  territorios: TerritorioConquistado[];
  missoes: Missao[];
  /** Cartas "Vitória de Combate", que só o Império ganha. Cada uma vale 1 estrela. */
  vitoriasDeCombate: number;
  /** Conquistas cumpridas, abertas na mesa. */
  conquistas: Conquista[];
  /** Objetivo secreto; null depois de cumprido e 'oculta' na visão dos rivais. */
  secreta: Conquista | 'oculta' | null;
}

export interface Pilha<T> {
  deck: T[];
  descarte: T[];
}

export type LinhaMercado = 'mecha' | 'piloto' | 'fogo' | 'melhoria';

export interface Pilhas {
  mecha: Pilha<Mecha>;
  piloto: Pilha<Piloto>;
  fogo: Pilha<Fogo>;
  recurso: Pilha<Recurso>;
  melhoria: Pilha<Melhoria>;
  ranking: Pilha<Ranking>;
  missao: Pilha<Missao>;
}

export interface Mercado {
  mecha: (Mecha | null)[];
  piloto: (Piloto | null)[];
  fogo: (Fogo | null)[];
  melhoria: (Melhoria | null)[];
}

export type Lado = 'ataque' | 'defesa';

export interface Alvo {
  territorioId: string;
  /** null quando o território é independente. */
  dono: JogadorId | null;
}

/** O que um lado causou ao outro durante o combate. */
export interface FeitosDoLado {
  mechasDestruidos: number[];
  pilotosEliminados: number[];
  fogoUsado: number;
}

/** Carta já jogada que espera o adversário escolher o alvo (Liderança) ou anulá-la (Interceptar). */
export interface Disparo {
  carta: Fogo;
  /** null enquanto a Liderança escolhe. */
  alvoId: string | null;
}

export interface Combate {
  /** Território disputado; null em uma Missão. */
  alvo: Alvo | null;
  territorio: Territorio | null;
  missao: Missao | null;
  jogadores: Record<Lado, JogadorId>;
  unidades: Record<Lado, Unidade[]>;
  /** Poder de Fogo sacado do deck para o lado sem mão (independentes, Missões e Império); null usa a mão. */
  fogoNaMesa: Record<Lado, Fogo[] | null>;
  /** O jogo decide pelo lado: Império, e defesas no modo solo. */
  automatico: Record<Lado, boolean>;
  vez: Lado;
  passesSeguidos: number;
  /** Disparos antecipados (Alcance aprimorado) ainda por fazer, antes da troca de tiros. */
  previos: Lado[];
  /** Sequência da Cadência aprimorada em curso: só cartas de valor 5 ou menor. */
  rajada: boolean;
  /** Cartas jogadas por lado e quantas já foram recuperadas (Corpo a corpo). */
  jogadas: Record<Lado, string[]>;
  recuperadas: Record<Lado, number>;
  disparo: Disparo | null;
  /** Habilidades de Ranking já usadas, no formato `efeito:piloto`. */
  usos: string[];
  /** Corpo a corpo: cartas que o lado pode recuperar agora, porque o Mecha atingido foi destruído. */
  recuperacao: { lado: Lado; ids: string[] } | null;
  /** Mechas tomados pelo Ataque mortal; ficam com quem vencer. */
  capturados: Unidade[];
  /** Cartas de Poder de Fogo que o atacante ainda pode gastar; null é sem limite. */
  cartasRestantes: number | null;
  /** Dados para as Conquistas. */
  presentes: { mechas: number[]; pilotos: number[] };
  especialistasNoAtaque: number;
  feitos: Record<Lado, FeitosDoLado>;
}

export interface ResultadoCombate {
  /** Nome do território ou da Missão. */
  local: string;
  missao: boolean;
  atacante: JogadorId;
  defensor: JogadorId;
  independente: boolean;
  forcaAtaque: number;
  forcaDefesa: number;
  conquistado: boolean;
  semDefesa: boolean;
}

/** O vencedor escolhe 1 das cartas e o Piloto que a recebe; a outra volta ao topo do deck. */
export interface Promocao {
  jogador: JogadorId;
  cartas: Ranking[];
  unidadeIds: string[];
}

/** Depois de um recuo, o defensor pode jogar 1 Poder de Fogo em um Mecha do atacante. */
export interface Revide {
  jogador: JogadorId;
  atacante: JogadorId;
  /** Carta sacada do deck, para território independente; null usa a mão. */
  carta: Fogo | null;
}

export interface FimDeJogo {
  motivo: 'estrelas' | 'territorios';
  /** Mais de um id significa empate. */
  vencedores: JogadorId[];
}

export interface Estado {
  jogadores: Record<JogadorId, Jogador>;
  pilhas: Pilhas;
  mercado: Mercado;
  independentes: Territorio[];
  /** A única Missão revelada. */
  missao: Missao | null;
  promocao: Promocao | null;
  revide: Revide | null;
  /** Modos solo e cooperativo; null no competitivo. */
  imperio: {
    emTurno: boolean;
    /** Trecho do registro com o último turno do Império. */
    relatorio: string[];
  } | null;
  /** Conquistas comuns ainda disponíveis. */
  conquistas: Conquista[];
  /** Conquistas entregues neste turno, para aviso na mesa. */
  novasConquistas: { jogador: JogadorId; conquista: Conquista }[];
  selecaoFeita: Record<JogadorId, boolean>;
  mercadoRenovado: boolean;
  /** As 2 cartas olhadas na ação Investimentos. */
  investimento: Recurso[] | null;
  alvo: Alvo | null;
  /** Mechas vistos no Reconhecimento. Só o atacante enxerga. */
  reconhecimento: Mecha[] | null;
  /** Atacantes já declarados, enquanto o dono do território decide a defesa. */
  atacantes: Unidade[];
  combate: Combate | null;
  ultimoCombate: ResultadoCombate | null;
  registro: string[];
}

/** Embaralhador injetado, para que as regras não dependam do boardgame.io. */
export type Embaralhar = <T>(cartas: T[]) => T[];
