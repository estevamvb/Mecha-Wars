import type { EfeitoMelhoria, Melhoria } from '../regras/tipos';

/** 8 Melhorias, 2 cópias de cada. Textos do manual v1.0. */
const CARTAS: [efeito: EfeitoMelhoria, imagem: string, nome: string, custo: number, texto: string][] = [
  ['blindagem4', 'melhoria-blindagem-1', 'Blindagem nível 1', 4, 'O Mecha suporta Dano igual ao seu nível +4.'],
  ['blindagem8', 'melhoria-blindagem2', 'Blindagem nível 2', 8, 'O Mecha suporta Dano igual ao seu nível +8.'],
  ['armamento', 'melhoria-armamento-pesado', 'Armamento pesado', 5, 'Permite usar Poder de Fogo de qualquer valor.'],
  ['escudo', 'melhoria-escudo-defletor', 'Escudo defletor', 5, 'O Mecha não recebe Poder de Fogo de valor 5 ou menor.'],
  ['pem', 'melhoria-feixe-pem', 'Feixe de P.E.M.', 5, 'Mechas inimigos de nível 3 ou menor, e seus Pilotos, não somam força.'],
  ['cadencia', 'melhoria-cadencia', 'Cadência aprimorada', 5, 'Na sua vez, jogue em sequência quantas cartas de valor 5 ou menor quiser.'],
  ['alcance', 'melhoria-alcance-aprimorado', 'Alcance aprimorado', 5, 'Jogue 1 carta de Poder de Fogo antes de o combate começar.'],
  ['corpo', 'melhoria-corpo-a-corpo', 'Corpo a corpo', 5, '1 vez por combate, ao eliminar um Mecha, recupere 1 carta de valor 5 ou menor que você jogou nele.'],
];

export const criarMelhorias = (): Melhoria[] =>
  CARTAS.flatMap(([efeito, imagem, nome, custo, texto]) =>
    ['a', 'b'].map((copia) => ({
      tipo: 'melhoria' as const, id: `${imagem}-${copia}`, imagem, efeito, nome, custo, texto,
    })),
  );
