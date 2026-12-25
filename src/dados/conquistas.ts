import type { Conquista, Cor } from '../regras/tipos';

/** Texto e número das cartas de Conquista do Protótipo 1.0. Cada uma vale 1 estrela. */
const CARTAS: { numero: number; texto: string; cor?: Cor; minJogadores?: number; pendente?: true }[] = [
  { numero: 1, texto: 'Conquistar os 3 territórios vermelhos', cor: 'vermelho' },
  { numero: 2, texto: 'Conquistar os 3 territórios amarelos', cor: 'amarelo' },
  { numero: 3, texto: 'Conquistar os 3 territórios azuis', cor: 'azul' },
  { numero: 4, texto: 'Conquistar os 3 territórios verdes', cor: 'verde' },
  { numero: 5, texto: 'Conquistar 3 territórios de 3 cores diferentes', minJogadores: 3 },
  { numero: 6, texto: 'Eliminar um piloto de nível 8 ou superior' },
  { numero: 7, texto: 'Destruir um mecha de nível 8 ou superior' },
  { numero: 8, texto: 'Destruir 2 mechas em um único combate' },
  { numero: 9, texto: 'Vencer um combate onde haja pelo menos um mecha nível 10' },
  { numero: 10, texto: 'Vencer um combate onde haja pelo menos um piloto nível 10' },
  { numero: 11, texto: 'Possuir 4 mechas de mesmo nível' },
  { numero: 12, texto: 'Possuir 4 pilotos de nível 8 ou mais' },
  { numero: 13, texto: 'Possuir todos os 8 tipos de ícones de armas nos mechas em jogo' },
  { numero: 14, texto: 'Conquistar um território de um jogador adversário' },
  { numero: 15, texto: 'Conquistar 2 territórios de 2 ou mais estrelas' },
  // Dependem de Melhorias e Ranking, ainda não programados: ficam fora do deck por enquanto.
  { numero: 16, texto: 'Possuir pelo menos 4 mechas com pelo menos 1 melhoria cada', pendente: true },
  { numero: 17, texto: 'Possuir um total de 3 cartas de Ranking em seus pilotos em jogo', pendente: true },
  { numero: 18, texto: 'Utilizar em um combate um total de 30 ou mais níveis em Poder de Fogo' },
  { numero: 19, texto: 'Atacar com 4 ou mais pilotos anexados a mechas com os quais possua especialidade' },
  { numero: 20, texto: 'Eliminar em combate um total de níveis em pilotos e mechas maior ou igual a 30' },
];

/** Deck da partida: sem as cartas para mais jogadores e sem cores que não estão em jogo. */
export const criarConquistas = (numJogadores: number, cores: Cor[]): Conquista[] =>
  CARTAS
    .filter((c) => !c.pendente && numJogadores >= (c.minJogadores ?? 0) && (!c.cor || cores.includes(c.cor)))
    .map(({ numero, texto }) => ({
      id: `conquista-${numero}`, imagem: `conquista-${numero}`, numero, texto,
    }));
