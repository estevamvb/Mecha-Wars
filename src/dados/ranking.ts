import type { EfeitoRanking, Ranking } from '../regras/tipos';

/** 10 cartas de Ranking, 2 cópias de cada. Textos do manual v1.0 e da planilha de cartas do projeto. */
const CARTAS: [efeito: EfeitoRanking, imagem: string, nome: string, texto: string][] = [
  ['experiencia', 'ranking-experiencia1', 'Experiência', 'Nível do Piloto +2.'],
  ['ofensiva', 'ranking-tatica-ofensiva', 'Táticas ofensivas', 'Nível do Piloto +4 quando ataca.'],
  ['defensiva', 'ranking-tatica-defensiva', 'Táticas defensivas', 'Nível do Piloto +4 quando defende.'],
  ['manobras', 'ranking-manobra-evasiva', 'Manobras evasivas',
    'A primeira carta de Poder de Fogo usada contra o Mecha deste Piloto, em cada combate, é descartada sem efeito.'],
  ['interceptar', 'ranking-interceptar', 'Interceptar',
    '1 vez por combate, descarte 1 Poder de Fogo da mão para anular uma carta usada contra o Mecha deste Piloto.'],
  ['lideranca', 'ranking-lideranca', 'Liderança', 'Você escolhe os alvos do Poder de Fogo usado contra a sua equipe.'],
  ['coordenado', 'ranking-ataque-coordenado', 'Ataque coordenado',
    'Com 3 Mechas ativos na equipe, descarte 3 Poder de Fogo para eliminar um Mecha inimigo.'],
  ['ceu', 'ranking-morte-vinda-do-ceu', 'Morte vinda do céu',
    '1 vez por combate, descarte 1 Poder de Fogo para destruir um Mecha inimigo de nível menor que o deste Piloto.'],
  ['mortal', 'ranking-ataque-mortal', 'Ataque mortal',
    'Descarte 3 Poder de Fogo para eliminar um Piloto inimigo. O Mecha dele sai do combate e fica com quem vencer.'],
  ['planejamento', 'ranking-planejamento', 'Planejamento', 'Compre 1 Poder de Fogo no início de cada combate.'],
];

export const criarRanking = (): Ranking[] =>
  CARTAS.flatMap(([efeito, imagem, nome, texto]) =>
    ['a', 'b'].map((copia) => ({
      tipo: 'ranking' as const, id: `${imagem}-${copia}`, imagem, efeito, nome, texto,
    })),
  );
