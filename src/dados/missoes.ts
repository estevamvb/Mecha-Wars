import type { Missao } from '../regras/tipos';

type Requisito = Pick<Missao, 'nivelMax' | 'nivelMin' | 'maxMechas' | 'umaCartaPorMecha'>;

/** 10 Missões, 1 cópia de cada, transcritas das artes e do manual v1.0. */
const CARTAS: [imagem: string, nome: string, unidades: number, fogo: number, estrelas: number, requisito: Requisito, texto: string][] = [
  ['missao-infiltracao1', 'Infiltração I', 2, 2, 1, { nivelMax: 5 }, 'Só Mechas de nível 5 ou menor.'],
  ['missao-infiltracao2', 'Infiltração II', 3, 3, 2, { nivelMax: 5 }, 'Só Mechas de nível 5 ou menor.'],
  ['missao-infiltracao3', 'Infiltração III', 4, 4, 3, { nivelMax: 5 }, 'Só Mechas de nível 5 ou menor.'],
  ['missao-invasao1', 'Invasão I', 3, 6, 2, {}, 'Sem requisito.'],
  ['missao-invasao2', 'Invasão II', 4, 8, 3, {}, 'Sem requisito.'],
  ['missao-extracao1', 'Extração', 3, 6, 2, { nivelMin: 8 }, 'Só Mechas de nível 8 ou maior.'],
  // A carta diz que os defensores usam Poder de Fogo de qualquer nível, o que já vale em todo combate.
  ['missao-sabotagem1', 'Sabotagem I', 2, 2, 2, { nivelMax: 5 }, 'Só Mechas de nível 5 ou menor.'],
  ['missao-sabotagem2', 'Sabotagem II', 3, 3, 3, { nivelMax: 5 }, 'Só Mechas de nível 5 ou menor.'],
  ['missao-escolta1', 'Escolta', 3, 6, 3, { maxMechas: 2 }, 'No máximo 2 Mechas.'],
  ['missao-interceptacao1', 'Interceptação', 2, 4, 2, { nivelMax: 7, umaCartaPorMecha: true },
    'Só Mechas de nível 7 ou menor. Quem ataca usa no máximo 1 Poder de Fogo por Mecha enviado.'],
];

export const criarMissoes = (): Missao[] =>
  CARTAS.map(([imagem, nome, unidades, fogo, estrelas, requisito, texto]) =>
    ({ id: imagem, imagem, nome, unidades, fogo, estrelas, texto, ...requisito }));
