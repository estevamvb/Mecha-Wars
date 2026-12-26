/** Id do Império em `G.jogadores`; ele não ocupa um assento do boardgame.io. */
export const IMPERIO = 'imperio';

/** Números que vêm do manual e das decisões de Estevam. */
export const REGRAS = {
  estrelasParaVencer: 8,
  pontosIniciais: 30,
  vagasMercado: 4,
  limiteMao: 10,
  cartasInvestimento: 2,
  /** O vencedor saca 2 cartas de Ranking e fica com 1. */
  cartasPromocao: 2,
  prateadasPorPonto: 10,
  /** Script do Império. */
  unidadesParaAtacar: 6,
  atacantesDoImperio: 3,
  defensoresDoImperio: 2,
  cartasVitoriaDeCombate: 5,
} as const;

/** Pontos em que o manual 1.0 era omisso; confirmados por Estevam. Ver docs/DECISOES.md. */
export const CONFIRMADO = {
  /** Confirmado por Estevam em 25/12/2026. */
  bonusEspecialidade: 2,
  /** O combate termina quando os dois lados passam em sequência. */
  passesParaEncerrar: 2,
} as const;
