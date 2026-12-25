import { PROVISORIO } from './config';
import { comprar } from './pilhas';
import type {
  Alvo, Combate, EfeitoMelhoria, Embaralhar, Estado, Fogo, JogadorId, Lado, ResultadoCombate, Territorio, Unidade,
} from './tipos';
import { aplicarDano, bonusEspecialidade, forcaUnidade, podeReceber, tem, unidadeDeMecha } from './unidades';

export const outroLado = (lado: Lado): Lado => (lado === 'ataque' ? 'defesa' : 'ataque');

/** Nível do Piloto Comandante: o maior entre os Pilotos anexados a Mechas. */
export const nivelComandante = (unidades: Unidade[]): number =>
  Math.max(0, ...unidades.map((u) => (u.mecha && u.piloto ? u.piloto.nivel : 0)));

/** Quantas cópias de uma Melhoria estão ativas em um lado do combate. */
export const melhoriasAtivas = (c: Combate, lado: Lado, efeito: EfeitoMelhoria): number =>
  c.unidades[lado].reduce((total, u) => total + tem(u, efeito), 0);

/** O Feixe de P.E.M. inimigo anula unidades com Mecha de nível 3 ou menor. */
export const anulada = (c: Combate, lado: Lado, u: Unidade): boolean =>
  u.mecha !== null && u.mecha.nivel <= 3 && melhoriasAtivas(c, outroLado(lado), 'pem') > 0;

export const forcaTotal = (c: Combate, lado: Lado): number =>
  c.unidades[lado].reduce((total, u) => total + (anulada(c, lado, u) ? 0 : forcaUnidade(u)), 0) +
  (lado === 'defesa' ? c.territorio.nivel : 0);

/** Cartas que o lado tem para jogar. */
export const fogoDoLado = (G: Estado, c: Combate, lado: Lado): Fogo[] =>
  lado === 'defesa' && c.fogoDefesa ? c.fogoDefesa : G.jogadores[c.jogadores[lado]]!.fogo;

/** O atacante só usa cartas até o Nível do seu maior Mecha; o defensor usa qualquer uma. */
export const limiteFogo = (c: Combate, lado: Lado): number =>
  lado === 'defesa' || melhoriasAtivas(c, 'ataque', 'armamento') > 0 ? Infinity : Math.max(0, ...c.unidades.ataque.map((u) => u.mecha?.nivel ?? 0));

const VALOR_BAIXO = 5;

/** A carta pode ser jogada agora por quem está na vez? */
export const podeUsar = (c: Combate, carta: Fogo): boolean =>
  carta.nivel <= limiteFogo(c, c.vez) && (!c.rajada || carta.nivel <= VALOR_BAIXO);

export function territorioDoAlvo(G: Estado, alvo: Alvo): Territorio | undefined {
  return alvo.dono === null
    ? G.independentes.find((t) => t.id === alvo.territorioId)
    : G.jogadores[alvo.dono]?.territorios.find((t) => t.carta.id === alvo.territorioId)?.carta;
}

export function iniciarCombate(
  G: Estado,
  dados: { alvo: Alvo; territorio: Territorio; atacante: JogadorId; defensor: JogadorId;
    atacantes: Unidade[]; defensores: Unidade[]; fogoDefesa: Fogo[] | null },
): Combate {
  const { atacantes, defensores } = dados;
  const todas = [...atacantes, ...defensores];
  const semFeitos = () => ({ mechasDestruidos: [], pilotosEliminados: [], fogoUsado: 0 });
  G.combate = {
    alvo: dados.alvo,
    territorio: dados.territorio,
    jogadores: { ataque: dados.atacante, defesa: dados.defensor },
    unidades: { ataque: atacantes, defesa: defensores },
    fogoDefesa: dados.fogoDefesa,
    vez: 'defesa',
    passesSeguidos: 0,
    previos: [],
    rajada: false,
    jogadas: { ataque: [], defesa: [] },
    recuperadas: { ataque: 0, defesa: 0 },
    presentes: {
      mechas: todas.flatMap((u) => u.mecha?.nivel ?? []),
      pilotos: todas.flatMap((u) => u.piloto?.nivel ?? []),
    },
    especialistasNoAtaque: atacantes.filter((u) => bonusEspecialidade(u) > 0).length,
    feitos: { ataque: semFeitos(), defesa: semFeitos() },
  };
  const c = G.combate;
  definirQuemComeca(c);
  const antecipados = (lado: Lado) => Array<Lado>(melhoriasAtivas(c, lado, 'alcance')).fill(lado);
  c.previos = [...antecipados(c.vez), ...antecipados(outroLado(c.vez))];
  c.vez = c.previos[0] ?? c.vez;
  return c;
}

/** Começa o lado do Comandante de maior nível; no empate, o defensor. */
function definirQuemComeca(c: Combate): void {
  c.vez = nivelComandante(c.unidades.ataque) > nivelComandante(c.unidades.defesa) ? 'ataque' : 'defesa';
}

function concluirPrevio(c: Combate): void {
  c.previos.shift();
  if (c.previos[0]) c.vez = c.previos[0];
  else definirQuemComeca(c);
}

/** Saca 1 Mecha, 1 Piloto e 1 Poder de Fogo por estrela do território. */
export function sacarDefensores(G: Estado, estrelas: number, embaralhar: Embaralhar) {
  const mechas = comprar(G.pilhas.mecha, estrelas, embaralhar);
  const pilotos = comprar(G.pilhas.piloto, estrelas, embaralhar);
  const fogo = comprar(G.pilhas.fogo, estrelas, embaralhar);
  const unidades = mechas.map((mecha, i) => ({
    ...unidadeDeMecha(mecha), piloto: pilotos[i] ?? null, destacada: true,
  }));
  // Se faltarem Mechas no jogo, os Pilotos sem par voltam ao descarte.
  G.pilhas.piloto.descarte.push(...pilotos.slice(mechas.length));
  return { unidades, fogo };
}

export type ErroDisparo = 'carta' | 'limite' | 'alvo' | 'escudo';

export function disparar(G: Estado, c: Combate, cartaId: string, alvoId: string): ErroDisparo | null {
  const mao = fogoDoLado(G, c, c.vez);
  const indice = mao.findIndex((f) => f.id === cartaId);
  const carta = mao[indice];
  if (!carta) return 'carta';
  if (!podeUsar(c, carta)) return 'limite';
  const ladoAlvo = outroLado(c.vez);
  const alvo = c.unidades[ladoAlvo].find((u) => u.id === alvoId);
  if (!alvo) return 'alvo';
  if (!podeReceber(alvo, carta)) return 'escudo';

  const nomeAlvo = (alvo.mecha ?? alvo.piloto)!.nome;
  mao.splice(indice, 1);
  const d = aplicarDano(alvo, carta);
  const feitos = c.feitos[c.vez];
  feitos.fogoUsado += carta.nivel;
  c.jogadas[c.vez].push(carta.id);
  if (d.mecha) feitos.mechasDestruidos.push(d.mecha.nivel);
  if (d.piloto) feitos.pilotosEliminados.push(d.piloto.nivel);
  G.pilhas.fogo.descarte.push(...d.fogo);
  if (d.mecha) G.pilhas.mecha.descarte.push(d.mecha);
  if (d.piloto) G.pilhas.piloto.descarte.push(d.piloto);
  G.pilhas.melhoria.descarte.push(...d.melhorias);
  c.unidades[ladoAlvo] = c.unidades[ladoAlvo].filter((u) => u.mecha || u.piloto);

  const efeito = {
    dano: 'sofreu dano',
    'mecha-destruido': 'foi destruído; o piloto está exposto',
    'mecha-e-piloto-destruidos': 'foi destruído com o piloto',
    'piloto-eliminado': 'foi eliminado',
  }[d.impacto];
  G.registro.push(`Poder de Fogo ${carta.nivel}: ${nomeAlvo} ${efeito}.`);
  c.passesSeguidos = 0;
  if (c.previos.length > 0) {
    concluirPrevio(c);
    return null;
  }
  // Cadência aprimorada: continua na vez enquanto houver carta baixa para jogar.
  c.rajada = carta.nivel <= VALOR_BAIXO && melhoriasAtivas(c, c.vez, 'cadencia') > 0;
  if (c.rajada && !podeDisparar(G, c, c.vez)) c.rajada = false;
  if (!c.rajada) c.vez = ladoAlvo;
  return null;
}

/** Abre mão do disparo. Encerrar uma rajada não conta como passe. */
export function passar(c: Combate): void {
  if (c.previos.length > 0) {
    concluirPrevio(c);
    return;
  }
  if (c.rajada) c.rajada = false;
  else c.passesSeguidos += 1;
  c.vez = outroLado(c.vez);
}

export const podeDisparar = (G: Estado, c: Combate, lado: Lado): boolean =>
  fogoDoLado(G, c, lado).some((f) =>
    f.nivel <= limiteFogo(c, lado) && (!(c.rajada && lado === c.vez) || f.nivel <= VALOR_BAIXO) &&
    c.unidades[outroLado(lado)].some((u) => podeReceber(u, f)));

/**
 * Cartas que o Corpo a corpo pode recuperar: de valor 5 ou menor, jogadas neste combate, no
 * descarte ou ainda anexadas a um inimigo (nesse caso, o Dano sai junto).
 */
export function recuperaveis(G: Estado, c: Combate, lado: Lado): Fogo[] {
  if (c.recuperadas[lado] >= melhoriasAtivas(c, lado, 'corpo')) return [];
  return [...G.pilhas.fogo.descarte, ...c.unidades[outroLado(lado)].flatMap((u) => u.danos)]
    .filter((f) => f.nivel <= VALOR_BAIXO && c.jogadas[lado].includes(f.id));
}

export function recuperar(G: Estado, c: Combate, cartaId: string): boolean {
  const carta = recuperaveis(G, c, c.vez).find((f) => f.id === cartaId);
  if (!carta) return false;
  const outras = (f: Fogo) => f.id !== cartaId;
  G.pilhas.fogo.descarte = G.pilhas.fogo.descarte.filter(outras);
  for (const u of c.unidades[outroLado(c.vez)]) u.danos = u.danos.filter(outras);
  c.jogadas[c.vez] = c.jogadas[c.vez].filter((id) => id !== cartaId);
  c.recuperadas[c.vez] += 1;
  fogoDoLado(G, c, c.vez).push(carta);
  G.registro.push(`Corpo a corpo: Poder de Fogo ${carta.nivel} voltou para a mão.`);
  return true;
}

const podeAgir = (G: Estado, c: Combate, lado: Lado): boolean =>
  podeDisparar(G, c, lado) || (recuperaveis(G, c, lado).length > 0 && c.unidades[outroLado(lado)].length > 0);

export const terminou = (G: Estado, c: Combate): boolean =>
  c.passesSeguidos >= PROVISORIO.passesParaEncerrar ||
  (!podeAgir(G, c, 'ataque') && !podeAgir(G, c, 'defesa'));

/** Transfere o território para o atacante, protegido até o fim do próximo turno dele. */
export function conquistar(G: Estado, alvo: Alvo, atacante: JogadorId): void {
  const carta = territorioDoAlvo(G, alvo)!;
  if (alvo.dono === null) {
    G.independentes = G.independentes.filter((t) => t.id !== carta.id);
  } else {
    const dono = G.jogadores[alvo.dono]!;
    dono.territorios = dono.territorios.filter((t) => t.carta.id !== carta.id);
  }
  // Conta o fim do turno atual e o fim do próximo.
  G.jogadores[atacante]!.territorios.push({ carta, protecao: 2 });
}

/** Regra de 2 jogadores: atacar outra Facção não deixa as unidades Destacadas. */
export function devolverAtacantes(
  G: Estado, atacante: JogadorId, unidades: Unidade[], independente: boolean, numJogadores: number,
): void {
  const destacada = independente || numJogadores > 2;
  for (const u of unidades) u.destacada = destacada;
  G.jogadores[atacante]!.base.push(...unidades);
}

export function encerrarCombate(G: Estado, c: Combate, numJogadores: number): ResultadoCombate {
  const forcaAtaque = forcaTotal(c, 'ataque');
  const forcaDefesa = forcaTotal(c, 'defesa');
  const conquistado = forcaAtaque > forcaDefesa;
  const independente = c.alvo.dono === null;

  if (conquistado) conquistar(G, c.alvo, c.jogadores.ataque);

  devolverAtacantes(G, c.jogadores.ataque, c.unidades.ataque, independente, numJogadores);

  if (independente) {
    for (const u of c.unidades.defesa) {
      if (u.mecha) G.pilhas.mecha.descarte.push(u.mecha);
      if (u.piloto) G.pilhas.piloto.descarte.push(u.piloto);
      G.pilhas.fogo.descarte.push(...u.danos);
    }
    G.pilhas.fogo.descarte.push(...(c.fogoDefesa ?? []));
  } else {
    for (const u of c.unidades.defesa) u.destacada = false;
    G.jogadores[c.jogadores.defesa]!.base.push(...c.unidades.defesa);
  }

  G.combate = null;
  G.ultimoCombate = {
    territorio: c.territorio.nome,
    atacante: c.jogadores.ataque,
    defensor: c.jogadores.defesa,
    independente, forcaAtaque, forcaDefesa, conquistado, semDefesa: false,
  };
  G.registro.push(
    `${c.territorio.nome}: ataque ${forcaAtaque} x ${forcaDefesa} defesa. ` +
    (conquistado ? 'Território conquistado.' : 'Ataque fracassado.'),
  );
  return G.ultimoCombate;
}
