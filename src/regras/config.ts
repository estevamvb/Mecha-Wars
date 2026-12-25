/** Números que vêm do manual v1.0. */
export const REGRAS = {
  estrelasParaVencer: 8,
  pontosIniciais: 30,
  vagasMercado: 4,
  limiteMao: 10,
  cartasInvestimento: 2,
} as const;

/**
 * Decisões PROVISÓRIAS, para pontos em que o manual é omisso ou ambíguo.
 * Cada uma está explicada em docs/DECISOES.md.
 */
export const PROVISORIO = {
  /** O manual cita o bônus de Especialidade, mas não informa o valor. */
  bonusEspecialidade: 2,
  /** O combate termina quando os dois lados passam em sequência. */
  passesParaEncerrar: 2,
} as const;
