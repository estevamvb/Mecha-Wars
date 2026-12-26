import { CONFIRMADO, IMPERIO, REGRAS } from './config';
import { comprar, descartarPiloto, descartarUnidade } from './pilhas';
import type {
  Alvo, Combate, EfeitoMelhoria, EfeitoRanking, Embaralhar, Estado, Fogo, JogadorId, Lado, Missao, ResultadoCombate,
  Territorio, Unidade,
} from './tipos';
import {
  aplicarDano, bonusEspecialidade, destruir, forcaUnidade, habilidade, nivelDoPiloto, podeReceber, prontas, tem,
  unidadeDeMecha, type Destrocos,
} from './unidades';

export const outroLado = (lado: Lado): Lado => (lado === 'ataque' ? 'defesa' : 'ataque');

/** Quem decide agora. Uma carta pendente (Liderança ou Interceptar) espera o lado que a recebe. */
export const ladoQueAge = (c: Combate): Lado => c.recuperacao?.lado ?? (c.disparo ? outroLado(c.vez) : c.vez);

/** Disputa entre duas Facções, ou com o Império; não vale para independentes e Missões. */
export const contraFaccao = (c: Combate): boolean => c.alvo !== null && c.alvo.dono !== null;

/** Nível do Piloto Comandante: o maior entre os Pilotos anexados a Mechas. */
export const nivelComandante = (unidades: Unidade[], lado?: Lado): number =>
  Math.max(0, ...unidades.map((u) => (u.mecha && u.piloto ? nivelDoPiloto(u, lado) : 0)));

/** Quantas cópias de uma Melhoria estão ativas em um lado do combate. */
export const melhoriasAtivas = (c: Combate, lado: Lado, efeito: EfeitoMelhoria): number =>
  c.unidades[lado].reduce((total, u) => total + tem(u, efeito), 0);

/** O Feixe de P.E.M. inimigo anula unidades com Mecha de nível 3 ou menor. */
export const anulada = (c: Combate, lado: Lado, u: Unidade): boolean =>
  u.mecha !== null && u.mecha.nivel <= 3 && melhoriasAtivas(c, outroLado(lado), 'pem') > 0;

export const forcaTotal = (c: Combate, lado: Lado): number =>
  c.unidades[lado].reduce((total, u) => total + (anulada(c, lado, u) ? 0 : forcaUnidade(u, lado)), 0) +
  (lado === 'defesa' ? c.territorio?.nivel ?? 0 : 0);

/** Cartas que o lado tem para jogar. */
export const fogoDoLado = (G: Estado, c: Combate, lado: Lado): Fogo[] =>
  c.fogoNaMesa[lado] ?? G.jogadores[c.jogadores[lado]]!.fogo;

/** Quantas cartas o lado ainda pode gastar. Só a Missão Interceptação limita, e só o ataque. */
export const cartasPermitidas = (c: Combate, lado: Lado): number =>
  lado === 'ataque' ? c.cartasRestantes ?? Infinity : Infinity;

function gastar(G: Estado, c: Combate, lado: Lado, ids: string[]): Fogo[] {
  const mao = fogoDoLado(G, c, lado);
  const cartas = mao.filter((f) => ids.includes(f.id));
  for (const carta of cartas) mao.splice(mao.indexOf(carta), 1);
  if (lado === 'ataque' && c.cartasRestantes !== null) c.cartasRestantes -= cartas.length;
  return cartas;
}

/** O atacante só usa cartas até o Nível do seu maior Mecha; o defensor usa qualquer uma. */
export const limiteFogo = (c: Combate, lado: Lado): number =>
  lado === 'defesa' || melhoriasAtivas(c, 'ataque', 'armamento') > 0
    ? Infinity : Math.max(0, ...c.unidades.ataque.map((u) => u.mecha?.nivel ?? 0));

const VALOR_BAIXO = 5;

/** A carta pode ser jogada agora por quem está na vez? */
export const podeUsar = (c: Combate, carta: Fogo): boolean =>
  cartasPermitidas(c, c.vez) > 0 && carta.nivel <= limiteFogo(c, c.vez) && (!c.rajada || carta.nivel <= VALOR_BAIXO);

export function territorioDoAlvo(G: Estado, alvo: Alvo): Territorio | undefined {
  return alvo.dono === null
    ? G.independentes.find((t) => t.id === alvo.territorioId)
    : G.jogadores[alvo.dono]?.territorios.find((t) => t.carta.id === alvo.territorioId)?.carta;
}

export function iniciarCombate(
  G: Estado,
  dados: { alvo?: Alvo; territorio?: Territorio; missao?: Missao; atacante: JogadorId; defensor: JogadorId;
    atacantes: Unidade[]; defensores: Unidade[];
    fogoNaMesa?: Partial<Record<Lado, Fogo[]>>; automatico?: Partial<Record<Lado, boolean>> },
  embaralhar: Embaralhar,
): Combate {
  const { atacantes, defensores } = dados;
  const todas = [...atacantes, ...defensores];
  const semFeitos = () => ({ mechasDestruidos: [], pilotosEliminados: [], fogoUsado: 0 });
  G.combate = {
    alvo: dados.alvo ?? null,
    territorio: dados.territorio ?? null,
    missao: dados.missao ?? null,
    jogadores: { ataque: dados.atacante, defesa: dados.defensor },
    unidades: { ataque: atacantes, defesa: defensores },
    fogoNaMesa: { ataque: null, defesa: null, ...dados.fogoNaMesa },
    automatico: { ataque: false, defesa: false, ...dados.automatico },
    vez: 'defesa',
    passesSeguidos: 0,
    previos: [],
    rajada: false,
    jogadas: { ataque: [], defesa: [] },
    recuperadas: { ataque: 0, defesa: 0 },
    disparo: null,
    usos: [],
    recuperacao: null,
    capturados: [],
    cartasRestantes: dados.missao?.umaCartaPorMecha ? atacantes.length : null,
    presentes: {
      mechas: todas.flatMap((u) => u.mecha?.nivel ?? []),
      pilotos: todas.flatMap((u) => u.piloto?.nivel ?? []),
    },
    especialistasNoAtaque: atacantes.filter((u) => bonusEspecialidade(u) > 0).length,
    feitos: { ataque: semFeitos(), defesa: semFeitos() },
  };
  const c = G.combate;
  for (const lado of ['ataque', 'defesa'] as const) {
    const cartas = comprar(G.pilhas.fogo, rankingsAtivos(c, lado, 'planejamento'), embaralhar);
    if (cartas.length === 0) continue;
    fogoDoLado(G, c, lado).push(...cartas);
    G.registro.push(`Planejamento: o lado ${lado === 'ataque' ? 'atacante' : 'defensor'} comprou ${cartas.length} Poder de Fogo.`);
  }
  definirQuemComeca(c);
  const antecipados = (lado: Lado) => Array<Lado>(melhoriasAtivas(c, lado, 'alcance')).fill(lado);
  c.previos = [...antecipados(c.vez), ...antecipados(outroLado(c.vez))];
  c.vez = c.previos[0] ?? c.vez;
  return c;
}

/** Começa o lado do Comandante de maior nível; no empate, o defensor. */
function definirQuemComeca(c: Combate): void {
  c.vez = nivelComandante(c.unidades.ataque, 'ataque') > nivelComandante(c.unidades.defesa, 'defesa') ? 'ataque' : 'defesa';
}

function concluirPrevio(c: Combate): void {
  c.previos.shift();
  if (c.previos[0]) c.vez = c.previos[0];
  else definirQuemComeca(c);
}

/** Saca a defesa do topo dos decks e anexa 1 Piloto a cada Mecha, na ordem em que saem. */
export function sacarDefensores(G: Estado, quantos: number, cartasDeFogo: number, embaralhar: Embaralhar) {
  const mechas = comprar(G.pilhas.mecha, quantos, embaralhar);
  const pilotos = comprar(G.pilhas.piloto, quantos, embaralhar);
  const fogo = comprar(G.pilhas.fogo, cartasDeFogo, embaralhar);
  const unidades = mechas.map((mecha, i) => ({
    ...unidadeDeMecha(mecha), piloto: pilotos[i] ?? null, destacada: true,
  }));
  // Se faltarem Mechas no jogo, os Pilotos sem par voltam ao descarte.
  for (const p of pilotos.slice(mechas.length)) descartarPiloto(G.pilhas, p);
  return { unidades, fogo };
}

// ---------- Ranking ----------

export const rankingsAtivos = (c: Combate, lado: Lado, efeito: EfeitoRanking): number =>
  c.unidades[lado].reduce((total, u) => total + habilidade(u, efeito), 0);

const chaveDeUso = (efeito: EfeitoRanking, u: Unidade) => `${efeito}:${u.piloto?.id}`;

/** Habilidade "1 vez por combate" ainda disponível; duas cópias valem duas vezes. */
const disponivel = (c: Combate, u: Unidade, efeito: EfeitoRanking): boolean =>
  c.usos.filter((uso) => uso === chaveDeUso(efeito, u)).length < habilidade(u, efeito);

export type EfeitoEspecial = 'coordenado' | 'ceu' | 'mortal';
const ESPECIAIS: Record<EfeitoEspecial, { nome: string; custo: number }> = {
  coordenado: { nome: 'Ataque coordenado', custo: 3 },
  ceu: { nome: 'Morte vinda do céu', custo: 1 },
  mortal: { nome: 'Ataque mortal', custo: 3 },
};

export interface Especial {
  efeito: EfeitoEspecial;
  nome: string;
  custo: number;
  /** Unidade do Piloto que tem a habilidade. */
  unidadeId: string;
  alvos: string[];
}

/** Habilidades que gastam Poder de Fogo no lugar de um disparo, com seus alvos possíveis. */
export function especiais(G: Estado, c: Combate, lado: Lado): Especial[] {
  if (c.previos.length > 0 || c.rajada || c.disparo || c.recuperacao) return [];
  const cartas = Math.min(fogoDoLado(G, c, lado).length, cartasPermitidas(c, lado));
  const ativas = c.unidades[lado].filter((u) => u.mecha && u.piloto);
  const inimigos = c.unidades[outroLado(lado)];
  const alvosDe = (efeito: EfeitoEspecial, u: Unidade): Unidade[] => {
    if (habilidade(u, efeito) === 0) return [];
    if (efeito === 'coordenado') return ativas.length >= 3 ? inimigos.filter((i) => i.mecha) : [];
    if (efeito === 'mortal') return inimigos.filter((i) => i.mecha && i.piloto);
    return disponivel(c, u, 'ceu') ? inimigos.filter((i) => i.mecha && i.mecha.nivel < u.mecha!.nivel) : [];
  };
  return ativas.flatMap((u) =>
    (Object.keys(ESPECIAIS) as EfeitoEspecial[]).map((efeito) => ({
      efeito, ...ESPECIAIS[efeito], unidadeId: u.id, alvos: alvosDe(efeito, u).map((i) => i.id),
    })),
  ).filter((e) => e.alvos.length > 0 && e.custo <= cartas);
}

export function usarEspecial(
  G: Estado, c: Combate, efeito: EfeitoEspecial, unidadeId: string, alvoId: string, cartaIds: string[],
): boolean {
  const especial = especiais(G, c, c.vez).find((e) => e.efeito === efeito && e.unidadeId === unidadeId);
  const mao = fogoDoLado(G, c, c.vez);
  if (!especial?.alvos.includes(alvoId) || cartaIds.length !== especial.custo ||
    !cartaIds.every((id) => mao.some((f) => f.id === id))) return false;

  const ladoAlvo = outroLado(c.vez);
  const alvo = c.unidades[ladoAlvo].find((u) => u.id === alvoId)!;
  G.pilhas.fogo.descarte.push(...gastar(G, c, c.vez, cartaIds));
  if (efeito === 'ceu') c.usos.push(chaveDeUso('ceu', c.unidades[c.vez].find((u) => u.id === unidadeId)!));

  if (efeito === 'mortal') {
    const { mecha, piloto } = alvo;
    c.feitos[c.vez].pilotosEliminados.push(piloto!.nivel);
    descartarPiloto(G.pilhas, piloto!);
    alvo.piloto = null;
    c.unidades[ladoAlvo] = c.unidades[ladoAlvo].filter((u) => u !== alvo);
    c.capturados.push(alvo);
    G.registro.push(`Ataque mortal: ${piloto!.nome} foi eliminado, e ${mecha!.nome} fica com quem vencer.`);
  } else {
    const { nome } = alvo.mecha!;
    recolher(G, c, destruir(alvo));
    G.registro.push(`${especial.nome}: ${nome} foi destruído.`);
  }
  c.passesSeguidos = 0;
  c.vez = ladoAlvo;
  return true;
}

// ---------- Disparos ----------

export type ErroDisparo = 'pendente' | 'carta' | 'limite' | 'alvo' | 'escudo';

/** Joga uma carta. Contra a Liderança, `alvoId` é ignorado: o adversário escolhe. */
export function disparar(G: Estado, c: Combate, cartaId: string, alvoId: string | null): ErroDisparo | null {
  if (c.disparo || c.recuperacao) return 'pendente';
  const carta = fogoDoLado(G, c, c.vez).find((f) => f.id === cartaId);
  if (!carta) return 'carta';
  if (!podeUsar(c, carta)) return 'limite';
  const ladoAlvo = outroLado(c.vez);
  const lideranca = rankingsAtivos(c, ladoAlvo, 'lideranca') > 0;
  const possiveis = c.unidades[ladoAlvo].filter((u) => podeReceber(u, carta));
  const alvo = lideranca ? possiveis[0] : c.unidades[ladoAlvo].find((u) => u.id === alvoId);
  if (!alvo) return 'alvo';
  if (!possiveis.includes(alvo)) return 'escudo';

  gastar(G, c, c.vez, [cartaId]);
  c.feitos[c.vez].fogoUsado += carta.nivel;
  c.jogadas[c.vez].push(carta.id);
  c.disparo = { carta, alvoId: null };
  // Com um só alvo possível, a Liderança não tem o que escolher.
  if (!lideranca || possiveis.length === 1) mirar(G, c, alvo.id);
  return null;
}

/** Define o alvo da carta pendente e resolve as defesas dele. */
export function mirar(G: Estado, c: Combate, alvoId: string): boolean {
  const { disparo } = c;
  const alvo = c.unidades[outroLado(c.vez)].find((u) => u.id === alvoId);
  if (!disparo || disparo.alvoId !== null || !alvo || !podeReceber(alvo, disparo.carta)) return false;
  disparo.alvoId = alvoId;
  if (disponivel(c, alvo, 'manobras')) {
    c.usos.push(chaveDeUso('manobras', alvo));
    anular(G, c, `Manobras evasivas: ${alvo.piloto!.nome} escapou do Poder de Fogo ${disparo.carta.nivel}.`);
  } else if (!podeInterceptar(G, c)) {
    atingir(G, c);
  }
  return true;
}

export function podeInterceptar(G: Estado, c: Combate): boolean {
  const lado = outroLado(c.vez);
  const alvo = c.unidades[lado].find((u) => u.id === c.disparo?.alvoId);
  return alvo !== undefined && disponivel(c, alvo, 'interceptar') &&
    fogoDoLado(G, c, lado).length > 0 && cartasPermitidas(c, lado) > 0;
}

/** Anula a carta pendente descartando outra da mão, ou aceita o Dano com `null`. */
export function responder(G: Estado, c: Combate, cartaId: string | null): boolean {
  if (!podeInterceptar(G, c)) return false;
  if (cartaId === null) {
    atingir(G, c);
    return true;
  }
  const lado = outroLado(c.vez);
  const usadas = gastar(G, c, lado, [cartaId]);
  if (usadas.length === 0) return false;
  G.pilhas.fogo.descarte.push(...usadas);
  const alvo = c.unidades[lado].find((u) => u.id === c.disparo!.alvoId)!;
  c.usos.push(chaveDeUso('interceptar', alvo));
  anular(G, c, `Interceptar: ${alvo.piloto!.nome} anulou o Poder de Fogo ${c.disparo!.carta.nivel}.`);
  return true;
}

function anular(G: Estado, c: Combate, texto: string): void {
  G.pilhas.fogo.descarte.push(c.disparo!.carta);
  G.registro.push(texto);
  concluirDisparo(G, c);
}

/** Leva ao descarte o que foi destruído pelo lado da vez e anota o feito. */
function recolher(G: Estado, c: Combate, d: Destrocos): void {
  const feitos = c.feitos[c.vez];
  G.pilhas.fogo.descarte.push(...d.fogo);
  G.pilhas.melhoria.descarte.push(...d.melhorias);
  if (d.mecha) {
    feitos.mechasDestruidos.push(d.mecha.nivel);
    G.pilhas.mecha.descarte.push(d.mecha);
    abrirRecuperacao(c, d.fogo);
  }
  if (d.piloto) {
    feitos.pilotosEliminados.push(d.piloto.nivel);
    descartarPiloto(G.pilhas, d.piloto);
  }
  const lado = outroLado(c.vez);
  c.unidades[lado] = c.unidades[lado].filter((u) => u.mecha || u.piloto);
}

function atingir(G: Estado, c: Combate): void {
  const { carta, alvoId } = c.disparo!;
  const alvo = c.unidades[outroLado(c.vez)].find((u) => u.id === alvoId)!;
  const nomeAlvo = (alvo.mecha ?? alvo.piloto)!.nome;
  const d = aplicarDano(alvo, carta);
  recolher(G, c, d);
  const efeito = {
    dano: 'sofreu dano',
    'mecha-destruido': 'foi destruído; o piloto está exposto',
    'mecha-e-piloto-destruidos': 'foi destruído com o piloto',
    'piloto-eliminado': 'foi eliminado',
  }[d.impacto];
  G.registro.push(`Poder de Fogo ${carta.nivel}: ${nomeAlvo} ${efeito}.`);
  concluirDisparo(G, c);
}

function concluirDisparo(G: Estado, c: Combate): void {
  const { carta } = c.disparo!;
  c.disparo = null;
  c.passesSeguidos = 0;
  if (c.previos.length > 0) {
    concluirPrevio(c);
    return;
  }
  // Cadência aprimorada: continua na vez enquanto houver carta baixa para jogar.
  c.rajada = carta.nivel <= VALOR_BAIXO && melhoriasAtivas(c, c.vez, 'cadencia') > 0;
  if (c.rajada && !podeDisparar(G, c, c.vez)) c.rajada = false;
  if (!c.rajada) c.vez = outroLado(c.vez);
}

/** Abre mão do disparo ou da recuperação. Encerrar uma rajada não conta como passe. */
export function passar(c: Combate): void {
  if (c.recuperacao) {
    c.recuperacao = null;
    return;
  }
  if (c.previos.length > 0) {
    concluirPrevio(c);
    return;
  }
  if (c.rajada) c.rajada = false;
  else c.passesSeguidos += 1;
  c.vez = outroLado(c.vez);
}

export const podeDisparar = (G: Estado, c: Combate, lado: Lado): boolean =>
  cartasPermitidas(c, lado) > 0 && fogoDoLado(G, c, lado).some((f) =>
    f.nivel <= limiteFogo(c, lado) && (!(c.rajada && lado === c.vez) || f.nivel <= VALOR_BAIXO) &&
    c.unidades[outroLado(lado)].some((u) => podeReceber(u, f)));

/** Corpo a corpo: as cartas de valor até 5 que o lado jogou no Mecha recém-destruído. */
function abrirRecuperacao(c: Combate, cartas: Fogo[]): void {
  if (c.recuperadas[c.vez] >= melhoriasAtivas(c, c.vez, 'corpo')) return;
  const ids = cartas.filter((f) => f.nivel <= VALOR_BAIXO && c.jogadas[c.vez].includes(f.id)).map((f) => f.id);
  if (ids.length > 0) c.recuperacao = { lado: c.vez, ids };
}

export const recuperaveis = (G: Estado, c: Combate): Fogo[] =>
  G.pilhas.fogo.descarte.filter((f) => c.recuperacao?.ids.includes(f.id));

export function recuperar(G: Estado, c: Combate, cartaId: string): boolean {
  const carta = recuperaveis(G, c).find((f) => f.id === cartaId);
  if (!carta) return false;
  const { lado } = c.recuperacao!;
  G.pilhas.fogo.descarte = G.pilhas.fogo.descarte.filter((f) => f.id !== cartaId);
  c.jogadas[lado] = c.jogadas[lado].filter((id) => id !== cartaId);
  c.recuperadas[lado] += 1;
  c.recuperacao = null;
  fogoDoLado(G, c, lado).push(carta);
  G.registro.push(`Corpo a corpo: Poder de Fogo ${carta.nivel} voltou para a mão.`);
  return true;
}

/** O lado tem alguma jogada além de passar? */
export const podeAgir = (G: Estado, c: Combate, lado: Lado): boolean =>
  podeDisparar(G, c, lado) || especiais(G, c, lado).length > 0;

export const terminou = (G: Estado, c: Combate): boolean =>
  c.disparo === null && c.recuperacao === null && (c.passesSeguidos >= CONFIRMADO.passesParaEncerrar ||
  (!podeAgir(G, c, 'ataque') && !podeAgir(G, c, 'defesa')));

// ---------- Desfecho ----------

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

/**
 * Com 2 Facções, atacar a outra não deixa as unidades Destacadas. O Império não aproveita essa
 * regra: o script dele separa as que atacam das que defendem.
 */
export function devolverAtacantes(
  G: Estado, atacante: JogadorId, unidades: Unidade[], outraFaccao: boolean, numFaccoes: number,
): void {
  const destacada = !outraFaccao || numFaccoes > 2 || atacante === IMPERIO;
  for (const u of unidades) u.destacada = destacada;
  G.jogadores[atacante]!.base.push(...unidades);
}

export function encerrarCombate(G: Estado, c: Combate, numFaccoes: number): ResultadoCombate {
  const forcaAtaque = forcaTotal(c, 'ataque');
  const forcaDefesa = forcaTotal(c, 'defesa');
  const conquistado = forcaAtaque > forcaDefesa;
  const outraFaccao = contraFaccao(c);
  const atacante = G.jogadores[c.jogadores.ataque]!;
  const local = (c.territorio ?? c.missao)!.nome;

  if (c.missao) (conquistado ? atacante.missoes : G.pilhas.missao.descarte).push(c.missao);
  else if (conquistado) conquistar(G, c.alvo!, c.jogadores.ataque);

  // Os Mechas do Ataque mortal seguem o destino das unidades de quem venceu.
  c.unidades[conquistado ? 'ataque' : 'defesa'].push(...c.capturados);
  devolverAtacantes(G, c.jogadores.ataque, c.unidades.ataque, outraFaccao, numFaccoes);
  if (outraFaccao) {
    // O Império não repete defensores: contra outro ataque, usa as próximas unidades.
    for (const u of c.unidades.defesa) u.destacada = c.jogadores.defesa === IMPERIO;
    G.jogadores[c.jogadores.defesa]!.base.push(...c.unidades.defesa);
  } else {
    for (const u of c.unidades.defesa) descartarUnidade(G.pilhas, u);
  }
  G.pilhas.fogo.descarte.push(...(c.fogoNaMesa.ataque ?? []), ...(c.fogoNaMesa.defesa ?? []));
  const vencedor = G.jogadores[c.jogadores[conquistado ? 'ataque' : 'defesa']]!;
  if (vencedor.id === IMPERIO) {
    vencedor.vitoriasDeCombate = Math.min(REGRAS.cartasVitoriaDeCombate, vencedor.vitoriasDeCombate + 1);
  }

  G.combate = null;
  G.ultimoCombate = {
    local,
    missao: c.missao !== null,
    atacante: c.jogadores.ataque,
    defensor: c.jogadores.defesa,
    independente: !outraFaccao, forcaAtaque, forcaDefesa, conquistado, semDefesa: false,
  };
  G.registro.push(
    `${local}: ataque ${forcaAtaque} x ${forcaDefesa} defesa. ` +
    (c.missao ? (conquistado ? 'Missão cumprida.' : 'Missão fracassada.')
      : conquistado ? 'Território conquistado.' : 'Ataque fracassado.'),
  );
  return G.ultimoCombate;
}

/**
 * A cada vitória, o vencedor saca 2 cartas de Ranking, fica com 1 e a dá a um Piloto que participou.
 * Não há prêmio para quem só controlou a defesa de um território independente ou de uma Missão, nem
 * para o Império, que marca a vitória com uma estrela.
 */
export function prepararPromocao(G: Estado, c: Combate, r: ResultadoCombate, embaralhar: Embaralhar): void {
  const lado: Lado = r.conquistado ? 'ataque' : 'defesa';
  if (c.jogadores[lado] === IMPERIO || (lado === 'defesa' && !contraFaccao(c))) return;
  const unidadeIds = c.unidades[lado].filter((u) => u.piloto).map((u) => u.id);
  if (unidadeIds.length === 0) return;
  const cartas = comprar(G.pilhas.ranking, REGRAS.cartasPromocao, embaralhar);
  if (cartas.length > 0) G.promocao = { jogador: c.jogadores[lado], cartas, unidadeIds };
}

export function promover(G: Estado, unidadeId: string, cartaId: string): boolean {
  const p = G.promocao;
  const piloto = G.jogadores[p?.jogador ?? '']?.base.find((u) => u.id === unidadeId)?.piloto;
  const carta = p?.cartas.find((r) => r.id === cartaId);
  if (!p?.unidadeIds.includes(unidadeId) || !piloto || !carta) return false;
  piloto.ranking.push(carta);
  G.pilhas.ranking.deck.unshift(...p.cartas.filter((r) => r !== carta));
  G.promocao = null;
  G.registro.push(`${piloto.nome} recebeu o Ranking ${carta.nome}.`);
  return true;
}

// ---------- Recuo ----------

/** Mechas que o revide pode atingir: os prontos para o ataque que não aconteceu. */
export const alvosDoRevide = (G: Estado, atacante: JogadorId, carta: Fogo | null): Unidade[] =>
  prontas(G.jogadores[atacante]!).filter((u) => carta === null || podeReceber(u, carta));

/** Joga 1 Poder de Fogo de graça contra quem recuou; `null` abre mão. */
export function revidar(G: Estado, cartaId: string | null, alvoId: string | null): boolean {
  const { jogador, atacante, carta: sacada } = G.revide!;
  if (cartaId === null) {
    if (sacada) G.pilhas.fogo.descarte.push(sacada);
    G.revide = null;
    return true;
  }
  const defensor = G.jogadores[jogador]!;
  const carta = (sacada ? [sacada] : defensor.fogo).find((f) => f.id === cartaId);
  const alvo = carta && alvosDoRevide(G, atacante, carta).find((u) => u.id === alvoId);
  if (!carta || !alvo) return false;
  const { nome } = alvo.mecha!;
  if (!sacada) defensor.fogo = defensor.fogo.filter((f) => f !== carta);
  const d = aplicarDano(alvo, carta);
  G.pilhas.fogo.descarte.push(...d.fogo);
  G.pilhas.melhoria.descarte.push(...d.melhorias);
  if (d.mecha) G.pilhas.mecha.descarte.push(d.mecha);
  if (d.piloto) descartarPiloto(G.pilhas, d.piloto);
  const dono = G.jogadores[atacante]!;
  dono.base = dono.base.filter((u) => u.mecha || u.piloto);
  G.revide = null;
  G.registro.push(`Durante o recuo, um Poder de Fogo ${carta.nivel} atingiu ${nome}${d.mecha ? ' e o destruiu' : ''}.`);
  return true;
}
