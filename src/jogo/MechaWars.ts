import type { Game, LongFormMove, MoveFn } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import { criarFogo, criarMechas, criarPilotos, criarRecursos, criarTerritorios } from '../dados/cartas';
import { criarConquistas } from '../dados/conquistas';
import { criarMelhorias } from '../dados/melhorias';
import { criarMissoes } from '../dados/missoes';
import { criarRanking } from '../dados/ranking';
import {
  alvosDoRevide, cartasPermitidas, conquistar, devolverAtacantes, disparar, encerrarCombate, fogoDoLado, iniciarCombate, ladoQueAge, mirar, outroLado,
  passar, prepararPromocao, promover, recuperar, responder, revidar, sacarDefensores, terminou, territorioDoAlvo,
  usarEspecial, type EfeitoEspecial,
} from '../regras/combate';
import { entregarConquistas, feitosDoCombate, type Feito } from '../regras/conquistas';
import { IMPERIO, REGRAS } from '../regras/config';
import {
  agirSozinho, alvoAutomatico, alvoDoImperio, deveAtacar, maioresUnidades, prepararImperio, reforcarImperio, repararImperio,
} from '../regras/imperio';
import { novaMissao, podeInvestir } from '../regras/missoes';
import { comprar, garantir, reporMercado } from '../regras/pilhas';
import type {
  Alvo, Estado, Jogador, JogadorId, LinhaMercado, Mecha, Piloto, Fogo, Unidade,
} from '../regras/tipos';
import { anexarPiloto, bonusEspecialidade, prontas, soma, unidadeDeMecha, unidadeDePiloto } from '../regras/unidades';
import { estrelasDosTerritorios, verificarVitoria } from '../regras/vitoria';
import { visaoDoJogador } from './visao';

/**
 * Tradução das regras (src/regras) para fases, turnos e jogadas do boardgame.io.
 *
 * Etapas do turno: preparacao > acao > [investimento | ataque > (revide | defesa > combate > promocao)] > reagrupamento
 * Uma Missão vai direto da ação para o combate.
 *
 * O Império joga no fim do turno de cada jogador, dentro da jogada `encerrarTurno`. Se ele atacar,
 * o dono do território passa por defesa > combate > promocao antes de o turno acabar.
 */
export type Etapa =
  | 'preparacao' | 'acao' | 'investimento' | 'ataque' | 'revide' | 'defesa' | 'combate' | 'promocao' | 'reagrupamento';

type Contexto = Parameters<MoveFn<Estado>>[0];

export interface Selecao {
  mechas: string[];
  pilotos: string[];
  fogo: string[];
}

/** Melhoria comprada e a unidade cujo Mecha a recebe. */
export interface CompraMelhoria {
  id: string;
  unidadeId: string;
}

export const nomeJogador = (id: JogadorId): string =>
  id === IMPERIO ? 'O Império' : `Facção ${Number(id) + 1}`;

// ---------- Utilidades ----------

/** Quase toda jogada toca em cartas ocultas; por isso só o "master" a executa. */
const jogada = (move: MoveFn<Estado>): LongFormMove<Estado> => ({ move, client: false });

const irPara = ({ events }: Contexto, etapa: Etapa) =>
  events.setActivePlayers({ currentPlayer: etapa });

const passarVezPara = ({ events }: Contexto, jogador: JogadorId, etapa: Etapa) =>
  events.setActivePlayers({ value: { [jogador]: etapa } });

const listaDeIds = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((id) => typeof id === 'string') && new Set(v).size === v.length;

/** Encontra todas as cartas pedidas, ou null se alguma não existir. */
function localizar<T extends { id: string }>(cartas: (T | null)[], ids: string[]): T[] | null {
  const achadas = ids.map((id) => cartas.find((c) => c?.id === id));
  return achadas.every((c) => c != null) ? (achadas as T[]) : null;
}

const semEstas = <T extends { id: string }>(cartas: T[], ids: string[]): T[] =>
  cartas.filter((c) => !ids.includes(c.id));

interface Pedido { mechas: Mecha[]; pilotos: Piloto[]; fogo: Fogo[]; custo: number }

function lerSelecao(G: Estado, selecao: Selecao): Pedido | null {
  if (!selecao || ![selecao.mechas, selecao.pilotos, selecao.fogo].every(listaDeIds)) return null;
  const mechas = localizar(G.mercado.mecha, selecao.mechas);
  const pilotos = localizar(G.mercado.piloto, selecao.pilotos);
  const fogo = localizar(G.mercado.fogo, selecao.fogo);
  if (!mechas || !pilotos || !fogo) return null;
  return { mechas, pilotos, fogo, custo: soma([...mechas, ...pilotos, ...fogo]) };
}

function retirarDoMercado(G: Estado, jogador: Jogador, pedido: Pedido): void {
  const retirar = <T extends { id: string }>(vagas: (T | null)[], cartas: T[]) =>
    vagas.map((c) => (c && cartas.some((x) => x.id === c.id) ? null : c));
  G.mercado.mecha = retirar(G.mercado.mecha, pedido.mechas);
  G.mercado.piloto = retirar(G.mercado.piloto, pedido.pilotos);
  G.mercado.fogo = retirar(G.mercado.fogo, pedido.fogo);
  jogador.base.push(...pedido.mechas.map(unidadeDeMecha), ...pedido.pilotos.map(unidadeDePiloto));
  jogador.fogo.push(...pedido.fogo);
}

function retirarDaBase(jogador: Jogador, unidades: Unidade[]): void {
  jogador.base = semEstas(jogador.base, unidades.map((u) => u.id));
}

/** Verifica as Conquistas de todos, a partir do jogador da vez, e registra as cumpridas. */
function verificarConquistas({ G, ctx }: Pick<Contexto, 'G' | 'ctx'>, feitos: Feito[] = []): void {
  const ordem: JogadorId[] = ctx.playOrder.map((_, i) => ctx.playOrder[(ctx.playOrderPos + i) % ctx.numPlayers]!);
  // O Império confere as dele no próprio turno e ao fim dos combates de que participa.
  if (G.imperio?.emTurno || feitos.some((f) => f.jogador === IMPERIO)) ordem.push(IMPERIO);
  for (const entrega of entregarConquistas(G, ordem, feitos)) {
    G.novasConquistas.push(entrega);
    G.registro.push(`${nomeJogador(entrega.jogador)} cumpriu a Conquista: ${entrega.conquista.texto}.`);
  }
}

const numFaccoes = ({ G, ctx }: Pick<Contexto, 'G' | 'ctx'>): number => ctx.numPlayers + (G.imperio ? 1 : 0);

/** Quem está à esquerda controla a defesa de territórios independentes e Missões. No solo, o jogo. */
const defesaNeutra = ({ ctx }: Contexto) => ({
  defensor: ctx.playOrder[(ctx.playOrderPos + 1) % ctx.numPlayers]!,
  automatico: { defesa: ctx.numPlayers === 1 },
});

/** Depois da ação: Reagrupamento do jogador, ou fim do turno do Império. */
function concluirAcao(c: Contexto): void {
  if (c.G.imperio?.emTurno) encerrarTurnoDoImperio(c);
  else irPara(c, 'reagrupamento');
}

/** Passa a vez no combate, ou o encerra e segue para o Reagrupamento. */
function continuarCombate(c: Contexto): void {
  const { G, random } = c;
  const combate = G.combate!;
  while (!terminou(G, combate)) {
    if (combate.automatico[ladoQueAge(combate)]) {
      agirSozinho(G, combate, random.Shuffle);
      continue;
    }
    if (combate.disparo || combate.recuperacao) {
      passarVezPara(c, combate.jogadores[ladoQueAge(combate)], 'combate');
      return;
    }
    // Quem não tem cartas, alvos ou direito a mais cartas passa automaticamente.
    const semCartas = fogoDoLado(G, combate, combate.vez).length === 0;
    const semJogada = semCartas || cartasPermitidas(combate, combate.vez) === 0 ||
      combate.unidades[outroLado(combate.vez)].length === 0;
    if (!semJogada) {
      passarVezPara(c, combate.jogadores[combate.vez], 'combate');
      return;
    }
    passar(combate);
  }
  const resultado = encerrarCombate(G, combate, numFaccoes(c));
  prepararPromocao(G, combate, resultado, random.Shuffle);
  verificarConquistas(c, feitosDoCombate(combate, resultado.conquistado));
  G.alvo = null;
  if (combate.missao) novaMissao(G, random.Shuffle);
  if (G.promocao) passarVezPara(c, G.promocao.jogador, 'promocao');
  else concluirAcao(c);
}

/** O dono abre mão do território, ou o Império não tem quem o defenda. */
function entregarTerritorio(c: Contexto, atacante: JogadorId, atacantes: Unidade[]): void {
  const { G } = c;
  const alvo = G.alvo!;
  const { nome } = territorioDoAlvo(G, alvo)!;
  conquistar(G, alvo, atacante);
  devolverAtacantes(G, atacante, atacantes, true, numFaccoes(c));
  G.alvo = null;
  G.ultimoCombate = {
    local: nome, missao: false, atacante, defensor: alvo.dono!, independente: false,
    forcaAtaque: 0, forcaDefesa: 0, conquistado: true, semDefesa: true,
  };
  G.registro.push(`${nomeJogador(atacante)} tomou ${nome} sem combate.`);
  // Tomar o território conta, mas não houve combate a vencer.
  verificarConquistas(c, [{
    jogador: atacante, venceu: false, tomouDeRival: true, mechasPresentes: [], pilotosPresentes: [],
    mechasDestruidos: [], pilotosEliminados: [], fogoUsado: 0,
    especialistasNoAtaque: atacantes.filter((u) => bonusEspecialidade(u) > 0).length,
  }]);
  concluirAcao(c);
}

// ---------- Turno do Império ----------

function jogarTurnoDoImperio(c: Contexto): void {
  const { G, random } = c;
  const imperio = G.jogadores[IMPERIO]!;
  G.imperio = { emTurno: true, relatorio: [] };
  G.registro.push('Turno do Império.');
  prepararImperio(G);
  reporMercado(G, random.Shuffle);

  const alvo = deveAtacar(G) ? alvoDoImperio(G, random.Shuffle) : null;
  if (!alvo) {
    reforcarImperio(G, random.Shuffle);
    encerrarTurnoDoImperio(c);
    return;
  }
  const atacantes = maioresUnidades(G, REGRAS.atacantesDoImperio);
  retirarDaBase(imperio, atacantes);
  for (const u of atacantes) u.destacada = true;
  G.alvo = alvo;
  G.atacantes = atacantes;
  G.registro.push(`O Império atacou ${territorioDoAlvo(G, alvo)!.nome}, da ${nomeJogador(alvo.dono!)}.`);
  passarVezPara(c, alvo.dono!, 'defesa');
}

function encerrarTurnoDoImperio(c: Contexto): void {
  const { G, events } = c;
  repararImperio(G);
  verificarConquistas(c);
  for (const t of G.jogadores[IMPERIO]!.territorios) t.protecao = Math.max(0, t.protecao - 1);
  G.imperio = { emTurno: false, relatorio: G.registro.slice(G.registro.lastIndexOf('Turno do Império.') + 1) };
  const fim = verificarVitoria(G);
  if (fim) events.endGame(fim);
  else events.endTurn();
}

// ---------- Jogadas ----------

const confirmarSelecao = jogada(({ G, random, events, playerID }, selecao: Selecao) => {
  const pedido = lerSelecao(G, selecao);
  if (!pedido || pedido.custo > REGRAS.pontosIniciais) return INVALID_MOVE;
  retirarDoMercado(G, G.jogadores[playerID]!, pedido);
  G.selecaoFeita[playerID] = true;
  G.registro.push(`${nomeJogador(playerID)} formou seu exército com ${pedido.custo} pontos.`);
  reporMercado(G, random.Shuffle);
  events.endTurn();
});

const anexar = jogada(({ G, playerID }, origemId: string, destinoId: string) => {
  if (anexarPiloto(G.jogadores[playerID]!, origemId, destinoId)) return INVALID_MOVE;
});

const renovarMercado = jogada(({ G, random }, linha: LinhaMercado, cartaId: string) => {
  if (G.mercadoRenovado || !['mecha', 'piloto', 'fogo', 'melhoria'].includes(linha)) return INVALID_MOVE;
  const vagas = G.mercado[linha] as ({ id: string } | null)[];
  const vaga = vagas.findIndex((c) => c?.id === cartaId);
  if (vaga < 0) return INVALID_MOVE;
  (G.pilhas[linha].descarte as unknown[]).push(vagas[vaga]);
  vagas[vaga] = null;
  G.mercadoRenovado = true;
  reporMercado(G, random.Shuffle);
});

/** Encerra a Preparação e executa a Fase de Recursos, que não tem escolhas. */
const receberRecursos = jogada((c) => {
  const { G, random, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  const cartas = comprar(G.pilhas.recurso, 1 + estrelasDosTerritorios(jogador), random.Shuffle);
  jogador.recursos.push(...cartas);
  G.registro.push(`${nomeJogador(playerID)} recebeu ${cartas.length} carta(s) de Recursos.`);
  irPara(c, 'acao');
});

const investir = jogada((c) => {
  const { G, random, playerID } = c;
  const cartas = comprar(G.pilhas.recurso, REGRAS.cartasInvestimento, random.Shuffle);
  G.registro.push(`${nomeJogador(playerID)} escolheu Investimentos.`);
  if (cartas.length === 0) {
    irPara(c, 'reagrupamento');
    return;
  }
  G.investimento = cartas;
  irPara(c, 'investimento');
});

const escolherInvestimento = jogada((c, cartaId: string) => {
  const { G, playerID } = c;
  const escolhida = G.investimento?.find((r) => r.id === cartaId);
  if (!escolhida) return INVALID_MOVE;
  G.jogadores[playerID]!.recursos.push(escolhida);
  G.pilhas.recurso.deck.unshift(...G.investimento!.filter((r) => r.id !== cartaId));
  G.investimento = null;
  irPara(c, 'reagrupamento');
});

const comprarNoMercado = jogada((c, selecao: Selecao, pagamentoIds: string[], extras: CompraMelhoria[] = []) => {
  const { G, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  const pedido = lerSelecao(G, selecao);
  if (!pedido || !listaDeIds(pagamentoIds)) return INVALID_MOVE;
  if (!Array.isArray(extras) || !listaDeIds(extras.map((e) => e?.id))) return INVALID_MOVE;
  const melhorias = localizar(G.mercado.melhoria, extras.map((e) => e.id));
  // A Melhoria pode ir para um Mecha da Base ou para um comprado agora.
  const comMecha = [...jogador.base, ...pedido.mechas.map(unidadeDeMecha)].filter((u) => u.mecha).map((u) => u.id);
  if (!melhorias || !extras.every((e) => comMecha.includes(e.unidadeId))) return INVALID_MOVE;
  const custo = melhorias.reduce((t, m) => t + m.custo, pedido.custo);
  if (custo === 0) return INVALID_MOVE;
  const pagamento = localizar(jogador.recursos, pagamentoIds);
  if (!pagamento) return INVALID_MOVE;
  // O excedente é desperdiçado.
  if (pagamento.reduce((t, r) => t + r.valor, 0) < custo) return INVALID_MOVE;
  jogador.recursos = semEstas(jogador.recursos, pagamentoIds);
  G.pilhas.recurso.descarte.push(...pagamento);
  retirarDoMercado(G, jogador, pedido);
  for (const [i, melhoria] of melhorias.entries()) {
    const unidade = jogador.base.find((u) => u.id === extras[i]!.unidadeId)!;
    unidade.melhorias.push(melhoria);
    G.mercado.melhoria = G.mercado.melhoria.map((m) => (m?.id === melhoria.id ? null : m));
    G.registro.push(`${nomeJogador(playerID)} instalou ${melhoria.nome} em ${unidade.mecha!.nome}.`);
  }
  G.registro.push(`${nomeJogador(playerID)} gastou ${custo} no Mercado.`);
  verificarConquistas(c);
  irPara(c, 'reagrupamento');
});

/** Escolhe o alvo e olha os Mechas do topo do deck. A partir daqui a ação está gasta. */
const reconhecer = jogada((c, alvo: Alvo) => {
  const { G, random, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  if (!alvo || alvo.dono === playerID) return INVALID_MOVE;
  // Contra o Império, os jogadores são aliados.
  if (G.imperio && alvo.dono !== null && alvo.dono !== IMPERIO) return INVALID_MOVE;
  const territorio = territorioDoAlvo(G, alvo);
  if (!territorio || prontas(jogador).length === 0 || jogador.fogo.length === 0) return INVALID_MOVE;
  if (alvo.dono !== null) {
    const posse = G.jogadores[alvo.dono]!.territorios.find((t) => t.carta.id === territorio.id)!;
    if (posse.protecao > 0) return INVALID_MOVE;
  }
  garantir(G.pilhas.mecha, territorio.estrelas, random.Shuffle);
  G.alvo = { territorioId: alvo.territorioId, dono: alvo.dono };
  G.reconhecimento = G.pilhas.mecha.deck.slice(0, territorio.estrelas);
  G.registro.push(`${nomeJogador(playerID)} fez o reconhecimento de ${territorio.nome}.`);
  irPara(c, 'ataque');
});

/** Desiste do ataque e perde a ação. O defensor ainda pode jogar 1 Poder de Fogo de graça. */
const recuar = jogada((c) => {
  const { G, random, playerID } = c;
  const { dono } = G.alvo!;
  G.alvo = null;
  G.reconhecimento = null;
  G.registro.push(`${nomeJogador(playerID)} recuou após o reconhecimento.`);

  // Territórios independentes e o Império não têm mão: a carta sai do topo do deck.
  const semMao = dono === null || dono === IMPERIO;
  const neutra = defesaNeutra(c);
  const jogador = dono ?? neutra.defensor;
  const carta = semMao ? comprar(G.pilhas.fogo, 1, random.Shuffle)[0] ?? null : null;
  const temCarta = semMao ? carta !== null : G.jogadores[jogador]!.fogo.length > 0;
  if (!temCarta) {
    irPara(c, 'reagrupamento');
    return;
  }
  G.revide = { jogador, atacante: playerID, carta };
  if (dono === IMPERIO || (dono === null && neutra.automatico.defesa)) {
    const alvo = alvoAutomatico(alvosDoRevide(G, playerID, carta), carta!, random.Shuffle);
    revidar(G, alvo ? carta!.id : null, alvo?.id ?? null);
    irPara(c, 'reagrupamento');
    return;
  }
  passarVezPara(c, jogador, 'revide');
});

const jogarRevide = jogada((c, cartaId: string | null, alvoId: string | null) => {
  if (c.G.revide?.jogador !== c.playerID || !revidar(c.G, cartaId, alvoId)) return INVALID_MOVE;
  irPara(c, 'reagrupamento');
});

const atacar = jogada((c, unidadeIds: string[]) => {
  const { G, random, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  if (!listaDeIds(unidadeIds) || unidadeIds.length === 0) return INVALID_MOVE;
  // Limite do manual: Mechas no ataque <= cartas de Poder de Fogo na mão.
  if (unidadeIds.length > jogador.fogo.length) return INVALID_MOVE;
  const atacantes = localizar(prontas(jogador), unidadeIds);
  if (!atacantes) return INVALID_MOVE;

  const alvo = G.alvo!;
  const territorio = territorioDoAlvo(G, alvo)!;
  retirarDaBase(jogador, atacantes);
  for (const u of atacantes) u.destacada = true;
  G.reconhecimento = null;

  if (alvo.dono === null) {
    // Por estrela: 1 Mecha, 1 Piloto e 1 Poder de Fogo.
    const { unidades, fogo } = sacarDefensores(G, territorio.estrelas, territorio.estrelas, random.Shuffle);
    iniciarCombate(G, {
      alvo, territorio, atacante: playerID, ...defesaNeutra(c),
      atacantes, defensores: unidades, fogoNaMesa: { defesa: fogo },
    }, random.Shuffle);
    continuarCombate(c);
    return;
  }
  if (alvo.dono === IMPERIO) {
    const defensores = maioresUnidades(G, REGRAS.defensoresDoImperio);
    if (defensores.length === 0) {
      entregarTerritorio(c, playerID, atacantes);
      return;
    }
    retirarDaBase(G.jogadores[IMPERIO]!, defensores);
    iniciarCombate(G, {
      alvo, territorio, atacante: playerID, defensor: IMPERIO, atacantes, defensores,
      // Igual ao ataque dele: 1 carta do deck por Mecha atacante.
      fogoNaMesa: { defesa: comprar(G.pilhas.fogo, atacantes.length, random.Shuffle) },
      automatico: { defesa: true },
    }, random.Shuffle);
    continuarCombate(c);
    return;
  }
  G.atacantes = atacantes;
  passarVezPara(c, alvo.dono, 'defesa');
});

/** Ação Investir em uma Missão: envia as unidades e saca a defesa do topo dos decks. */
const investirEmMissao = jogada((c, unidadeIds: string[]) => {
  const { G, random, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  if (!G.missao || !listaDeIds(unidadeIds)) return INVALID_MOVE;
  const atacantes = localizar(prontas(jogador), unidadeIds);
  if (!atacantes || !podeInvestir(G.missao, atacantes)) return INVALID_MOVE;
  if (atacantes.length > jogador.fogo.length) return INVALID_MOVE;

  const { missao } = G;
  const { unidades, fogo } = sacarDefensores(G, missao.unidades, missao.fogo, random.Shuffle);
  G.missao = null;
  retirarDaBase(jogador, atacantes);
  for (const u of atacantes) u.destacada = true;
  G.registro.push(`${nomeJogador(playerID)} investiu na Missão ${missao.nome}.`);
  iniciarCombate(G, {
    missao, atacante: playerID, ...defesaNeutra(c),
    atacantes, defensores: unidades, fogoNaMesa: { defesa: fogo },
  }, random.Shuffle);
  continuarCombate(c);
});

const defender = jogada((c, unidadeIds: string[]) => {
  const { G, ctx, random, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  if (!listaDeIds(unidadeIds)) return INVALID_MOVE;
  const defensores = localizar(prontas(jogador), unidadeIds);
  if (!defensores) return INVALID_MOVE;

  const alvo = G.alvo!;
  const territorio = territorioDoAlvo(G, alvo)!;
  const doImperio = G.imperio?.emTurno === true;
  const atacante = doImperio ? IMPERIO : ctx.currentPlayer;
  const atacantes = G.atacantes;
  G.atacantes = [];

  if (defensores.length === 0) {
    entregarTerritorio(c, atacante, atacantes);
    return;
  }
  retirarDaBase(jogador, defensores);
  for (const u of defensores) u.destacada = true;
  iniciarCombate(G, {
    alvo, territorio, atacante, defensor: playerID, atacantes, defensores,
    fogoNaMesa: doImperio ? { ataque: comprar(G.pilhas.fogo, atacantes.length, random.Shuffle) } : {},
    automatico: { ataque: doImperio },
  }, random.Shuffle);
  continuarCombate(c);
});

/** Só age quem está na vez dentro do combate. */
const naVez = ({ G, playerID }: Contexto): boolean =>
  G.combate !== null && G.combate.jogadores[ladoQueAge(G.combate)] === playerID;

const jogarFogo = jogada((c, cartaId: string, alvoId: string | null) => {
  if (!naVez(c) || disparar(c.G, c.G.combate!, cartaId, alvoId)) return INVALID_MOVE;
  continuarCombate(c);
});

const passarFogo = jogada((c) => {
  if (!naVez(c) || c.G.combate!.disparo) return INVALID_MOVE;
  passar(c.G.combate!);
  continuarCombate(c);
});

const recuperarFogo = jogada((c, cartaId: string) => {
  if (!naVez(c) || !recuperar(c.G, c.G.combate!, cartaId)) return INVALID_MOVE;
  continuarCombate(c);
});

/** Ataque coordenado, Morte vinda do céu e Ataque mortal. */
const usarHabilidade = jogada((
  c, efeito: EfeitoEspecial, unidadeId: string, alvoId: string, cartaIds: string[],
) => {
  if (!naVez(c) || !listaDeIds(cartaIds)) return INVALID_MOVE;
  if (!usarEspecial(c.G, c.G.combate!, efeito, unidadeId, alvoId, cartaIds)) return INVALID_MOVE;
  continuarCombate(c);
});

/** Liderança: quem recebe a carta decide onde ela acerta. */
const escolherAlvo = jogada((c, alvoId: string) => {
  if (!naVez(c) || !mirar(c.G, c.G.combate!, alvoId)) return INVALID_MOVE;
  continuarCombate(c);
});

/** Interceptar com uma carta da mão, ou aceitar o Dano com null. */
const interceptar = jogada((c, cartaId: string | null) => {
  if (!naVez(c) || !responder(c.G, c.G.combate!, cartaId)) return INVALID_MOVE;
  continuarCombate(c);
});

const promoverPiloto = jogada((c, unidadeId: string, cartaId: string) => {
  if (c.G.promocao?.jogador !== c.playerID || !promover(c.G, unidadeId, cartaId)) return INVALID_MOVE;
  verificarConquistas(c);
  concluirAcao(c);
});

/** Remove cartas de Dano pagando com Recursos de valor total igual ou maior. */
const reparar = jogada(({ G, playerID }, danoIds: string[], pagamentoIds: string[]) => {
  const jogador = G.jogadores[playerID]!;
  if (!listaDeIds(danoIds) || danoIds.length === 0 || !listaDeIds(pagamentoIds)) return INVALID_MOVE;
  const danos = localizar(jogador.base.flatMap((u) => u.danos), danoIds);
  const pagamento = localizar(jogador.recursos, pagamentoIds);
  if (!danos || !pagamento) return INVALID_MOVE;
  if (pagamento.reduce((t, r) => t + r.valor, 0) < soma(danos)) return INVALID_MOVE;
  for (const u of jogador.base) u.danos = semEstas(u.danos, danoIds);
  jogador.recursos = semEstas(jogador.recursos, pagamentoIds);
  G.pilhas.fogo.descarte.push(...danos);
  G.pilhas.recurso.descarte.push(...pagamento);
  G.registro.push(`${nomeJogador(playerID)} reparou ${soma(danos)} de dano.`);
});

const descartar = jogada(({ G, playerID }, ids: string[]) => {
  const jogador = G.jogadores[playerID]!;
  if (!listaDeIds(ids) || ids.length === 0) return INVALID_MOVE;
  if (!localizar([...jogador.recursos, ...jogador.fogo], ids)) return INVALID_MOVE;
  // O manual pede descarte até o limite, e não abaixo dele.
  if (tamanhoMao(jogador) - ids.length < REGRAS.limiteMao) return INVALID_MOVE;
  G.pilhas.recurso.descarte.push(...jogador.recursos.filter((r) => ids.includes(r.id)));
  G.pilhas.fogo.descarte.push(...jogador.fogo.filter((f) => ids.includes(f.id)));
  jogador.recursos = semEstas(jogador.recursos, ids);
  jogador.fogo = semEstas(jogador.fogo, ids);
});

const encerrarTurno = jogada((c) => {
  const { G, events, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  if (tamanhoMao(jogador) > REGRAS.limiteMao) return INVALID_MOVE;
  for (const t of jogador.territorios) t.protecao = Math.max(0, t.protecao - 1);
  const fim = verificarVitoria(G);
  if (fim) events.endGame(fim);
  else if (G.imperio) jogarTurnoDoImperio(c);
  else events.endTurn();
});

export const tamanhoMao = (j: Jogador): number => j.recursos.length + j.fogo.length;

// ---------- Jogo ----------

const jogadorNovo = (id: JogadorId): Jogador => ({
  id, base: [], recursos: [], fogo: [], territorios: [], missoes: [], vitoriasDeCombate: 0, conquistas: [], secreta: null,
});

/** Competitivo (2 a 4) ou contra o Império (1 a 4). */
export const criarJogo = (comImperio: boolean): Game<Estado> => ({
  name: 'mecha-wars',
  minPlayers: comImperio ? 1 : 2,
  maxPlayers: 4,
  disableUndo: true,

  setup: ({ ctx, random }) => {
    const vagas = () => Array<null>(REGRAS.vagasMercado).fill(null);
    const G: Estado = {
      jogadores: Object.fromEntries(
        [...ctx.playOrder, ...(comImperio ? [IMPERIO] : [])].map((id) => [id, jogadorNovo(id)]),
      ),
      pilhas: {
        mecha: { deck: random.Shuffle(criarMechas()), descarte: [] },
        piloto: { deck: random.Shuffle(criarPilotos()), descarte: [] },
        fogo: { deck: random.Shuffle(criarFogo()), descarte: [] },
        recurso: { deck: random.Shuffle(criarRecursos()), descarte: [] },
        melhoria: { deck: random.Shuffle(criarMelhorias()), descarte: [] },
        ranking: { deck: random.Shuffle(criarRanking()), descarte: [] },
        missao: { deck: random.Shuffle(criarMissoes()), descarte: [] },
      },
      mercado: { mecha: vagas(), piloto: vagas(), fogo: vagas(), melhoria: vagas() },
      // O Império conta como uma Facção; o manual prevê no máximo 4 filas.
      independentes: criarTerritorios(Math.min(4, ctx.numPlayers + (comImperio ? 1 : 0)), random.Shuffle),
      missao: null,
      promocao: null,
      revide: null,
      imperio: comImperio ? { emTurno: false, relatorio: [] } : null,
      conquistas: [],
      novasConquistas: [],
      selecaoFeita: Object.fromEntries(ctx.playOrder.map((id) => [id, false])),
      mercadoRenovado: false,
      investimento: null,
      alvo: null,
      reconhecimento: null,
      atacantes: [],
      combate: null,
      ultimoCombate: null,
      registro: [],
    };
    reporMercado(G, random.Shuffle);
    return G;
  },

  // Turnos e fases só avançam pelas jogadas acima.
  events: {
    endGame: false, endPhase: false, endTurn: false, setPhase: false,
    endStage: false, setStage: false, pass: false, setActivePlayers: false,
  },

  phases: {
    selecao: {
      start: true,
      next: 'guerra',
      moves: { confirmarSelecao },
      endIf: ({ G }) => Object.values(G.selecaoFeita).every(Boolean),
      turn: {
        // A escolha inicial vai do último jogador para o primeiro.
        order: {
          first: ({ ctx }) => ctx.numPlayers - 1,
          next: ({ ctx }) => (ctx.playOrderPos + ctx.numPlayers - 1) % ctx.numPlayers,
        },
      },
    },
    guerra: {
      // Passos 5 a 7 da preparação: a Missão e as Conquistas só aparecem depois da seleção inicial.
      onBegin: ({ G, ctx, random }) => {
        novaMissao(G, random.Shuffle);
        const cores = [...new Set(G.independentes.map((t) => t.cor))];
        const deck = random.Shuffle(criarConquistas(numFaccoes({ G, ctx }), cores));
        for (const id of ctx.playOrder) G.jogadores[id]!.secreta = deck.pop() ?? null;
        G.conquistas = deck.splice(0, numFaccoes({ G, ctx }) + 1);
      },
      turn: {
        order: {
          first: () => 0,
          next: ({ ctx }) => (ctx.playOrderPos + 1) % ctx.numPlayers,
        },
        activePlayers: { currentPlayer: 'preparacao' },
        onBegin: ({ G, ctx, random }) => {
          for (const u of G.jogadores[ctx.currentPlayer]!.base) {
            u.destacada = false;
            u.exposto = false;
          }
          G.mercadoRenovado = false;
          G.ultimoCombate = null;
          G.novasConquistas = [];
          reporMercado(G, random.Shuffle);
          verificarConquistas({ G, ctx });
        },
        stages: {
          preparacao: { moves: { anexar, renovarMercado, receberRecursos } },
          acao: { moves: { investir, comprarNoMercado, reconhecer, investirEmMissao } },
          investimento: { moves: { escolherInvestimento } },
          ataque: { moves: { atacar, recuar } },
          revide: { moves: { jogarRevide } },
          defesa: { moves: { defender } },
          combate: { moves: { jogarFogo, passarFogo, recuperarFogo, usarHabilidade, escolherAlvo, interceptar } },
          promocao: { moves: { promoverPiloto } },
          reagrupamento: { moves: { anexar, reparar, descartar, encerrarTurno } },
        },
      },
    },
  },

  playerView: ({ G, ctx, playerID }) => visaoDoJogador(G, ctx.currentPlayer, playerID),
});

export const MechaWars = criarJogo(false);
