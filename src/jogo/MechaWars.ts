import type { Game, LongFormMove, MoveFn } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import { criarFogo, criarMechas, criarPilotos, criarRecursos, criarTerritorios } from '../dados/cartas';
import { criarConquistas } from '../dados/conquistas';
import { criarMelhorias } from '../dados/melhorias';
import { criarMissoes } from '../dados/missoes';
import { criarRanking } from '../dados/ranking';
import {
  cartasPermitidas, conquistar, devolverAtacantes, disparar, encerrarCombate, fogoDoLado, iniciarCombate, ladoQueAge, mirar, outroLado,
  passar, prepararPromocao, promover, recuperar, recuperaveis, responder, sacarDefensores, terminou, territorioDoAlvo,
  usarEspecial, type EfeitoEspecial,
} from '../regras/combate';
import { entregarConquistas, feitosDoCombate, type Feito } from '../regras/conquistas';
import { REGRAS } from '../regras/config';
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
 * Etapas do turno: preparacao > acao > [investimento | ataque > defesa > combate > promocao] > reagrupamento
 * Uma Missão vai direto da ação para o combate.
 */
export type Etapa =
  | 'preparacao' | 'acao' | 'investimento' | 'ataque' | 'defesa' | 'combate' | 'promocao' | 'reagrupamento';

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

export const nomeJogador = (id: JogadorId): string => `Facção ${Number(id) + 1}`;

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
  const ordem = ctx.playOrder.map((_, i) => ctx.playOrder[(ctx.playOrderPos + i) % ctx.numPlayers]!);
  for (const entrega of entregarConquistas(G, ordem, feitos)) {
    G.novasConquistas.push(entrega);
    G.registro.push(`${nomeJogador(entrega.jogador)} cumpriu a Conquista: ${entrega.conquista.texto}.`);
  }
}

/** Passa a vez no combate, ou o encerra e segue para o Reagrupamento. */
function continuarCombate(c: Contexto): void {
  const { G, ctx, random } = c;
  const combate = G.combate!;
  while (!terminou(G, combate)) {
    if (combate.disparo) {
      passarVezPara(c, combate.jogadores[ladoQueAge(combate)], 'combate');
      return;
    }
    // Quem não tem cartas, alvos ou direito a mais cartas passa automaticamente.
    const semCartas = fogoDoLado(G, combate, combate.vez).length === 0 &&
      recuperaveis(G, combate, combate.vez).length === 0;
    const semJogada = semCartas || cartasPermitidas(combate, combate.vez) === 0 ||
      combate.unidades[outroLado(combate.vez)].length === 0;
    if (!semJogada) {
      passarVezPara(c, combate.jogadores[combate.vez], 'combate');
      return;
    }
    passar(combate);
  }
  const resultado = encerrarCombate(G, combate, ctx.numPlayers);
  prepararPromocao(G, combate, resultado, random.Shuffle);
  verificarConquistas(c, feitosDoCombate(combate, resultado.conquistado));
  G.alvo = null;
  if (combate.missao) novaMissao(G, random.Shuffle);
  if (G.promocao && G.promocao.unidadeIds.length > 1) {
    passarVezPara(c, G.promocao.jogador, 'promocao');
    return;
  }
  // Com um só Piloto, não há o que escolher.
  if (G.promocao) promover(G, G.promocao.unidadeIds[0]!);
  verificarConquistas(c);
  irPara(c, 'reagrupamento');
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

const comprarNoMercado = jogada((c, selecao: Selecao, pagamentoIds: string[], extra?: CompraMelhoria) => {
  const { G, playerID } = c;
  const jogador = G.jogadores[playerID]!;
  const pedido = lerSelecao(G, selecao);
  if (!pedido || !listaDeIds(pagamentoIds)) return INVALID_MOVE;
  const melhoria = extra ? G.mercado.melhoria.find((m) => m?.id === extra.id) : null;
  // A Melhoria pode ir para um Mecha da Base ou para um comprado agora.
  const mechaDoAlvo = extra && [...jogador.base, ...pedido.mechas.map(unidadeDeMecha)]
    .some((u) => u.id === extra.unidadeId && u.mecha);
  if (extra && (!melhoria || !mechaDoAlvo)) return INVALID_MOVE;
  const custo = pedido.custo + (melhoria?.custo ?? 0);
  if (custo === 0) return INVALID_MOVE;
  const pagamento = localizar(jogador.recursos, pagamentoIds);
  if (!pagamento) return INVALID_MOVE;
  // O excedente é desperdiçado.
  if (pagamento.reduce((t, r) => t + r.valor, 0) < custo) return INVALID_MOVE;
  jogador.recursos = semEstas(jogador.recursos, pagamentoIds);
  G.pilhas.recurso.descarte.push(...pagamento);
  retirarDoMercado(G, jogador, pedido);
  if (extra && melhoria) {
    const unidade = jogador.base.find((u) => u.id === extra.unidadeId)!;
    unidade.melhorias.push(melhoria);
    G.mercado.melhoria = [null];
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

const recuar = jogada((c) => {
  c.G.alvo = null;
  c.G.reconhecimento = null;
  c.G.registro.push(`${nomeJogador(c.playerID)} recuou após o reconhecimento.`);
  irPara(c, 'reagrupamento');
});

const atacar = jogada((c, unidadeIds: string[]) => {
  const { G, ctx, random, playerID } = c;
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
    // Quem está à esquerda do atacante controla a defesa do território.
    const esquerda = ctx.playOrder[(ctx.playOrderPos + 1) % ctx.numPlayers]!;
    iniciarCombate(G, {
      alvo, territorio, atacante: playerID, defensor: esquerda,
      atacantes, defensores: unidades, fogoDefesa: fogo,
    }, random.Shuffle);
    continuarCombate(c);
    return;
  }
  G.atacantes = atacantes;
  passarVezPara(c, alvo.dono, 'defesa');
});

/** Ação Investir em uma Missão: envia as unidades e saca a defesa do topo dos decks. */
const investirEmMissao = jogada((c, unidadeIds: string[]) => {
  const { G, ctx, random, playerID } = c;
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
    missao, atacante: playerID, defensor: ctx.playOrder[(ctx.playOrderPos + 1) % ctx.numPlayers]!,
    atacantes, defensores: unidades, fogoDefesa: fogo,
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
  const atacante = ctx.currentPlayer;
  const atacantes = G.atacantes;
  G.atacantes = [];

  if (defensores.length === 0) {
    conquistar(G, alvo, atacante);
    devolverAtacantes(G, atacante, atacantes, true, ctx.numPlayers);
    G.alvo = null;
    G.ultimoCombate = {
      local: territorio.nome, missao: false, atacante, defensor: playerID, independente: false,
      forcaAtaque: 0, forcaDefesa: 0, conquistado: true, semDefesa: true,
    };
    G.registro.push(`${nomeJogador(playerID)} entregou ${territorio.nome} sem combate.`);
    // Tomar o território conta, mas não houve combate a vencer.
    verificarConquistas(c, [{
      jogador: atacante, venceu: false, tomouDeRival: true, mechasPresentes: [], pilotosPresentes: [],
      mechasDestruidos: [], pilotosEliminados: [], fogoUsado: 0,
      especialistasNoAtaque: atacantes.filter((u) => bonusEspecialidade(u) > 0).length,
    }]);
    irPara(c, 'reagrupamento');
    return;
  }
  retirarDaBase(jogador, defensores);
  for (const u of defensores) u.destacada = true;
  iniciarCombate(G, {
    alvo, territorio, atacante, defensor: playerID, atacantes, defensores, fogoDefesa: null,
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

const promoverPiloto = jogada((c, unidadeId: string) => {
  if (c.G.promocao?.jogador !== c.playerID || !promover(c.G, unidadeId)) return INVALID_MOVE;
  verificarConquistas(c);
  irPara(c, 'reagrupamento');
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

const encerrarTurno = jogada(({ G, events, playerID }) => {
  const jogador = G.jogadores[playerID]!;
  if (tamanhoMao(jogador) > REGRAS.limiteMao) return INVALID_MOVE;
  for (const t of jogador.territorios) t.protecao = Math.max(0, t.protecao - 1);
  const fim = verificarVitoria(G);
  if (fim) events.endGame(fim);
  else events.endTurn();
});

export const tamanhoMao = (j: Jogador): number => j.recursos.length + j.fogo.length;

// ---------- Jogo ----------

export const MechaWars: Game<Estado> = {
  name: 'mecha-wars',
  minPlayers: 2,
  maxPlayers: 4,
  disableUndo: true,

  setup: ({ ctx, random }) => {
    const vagas = () => Array<null>(REGRAS.vagasMercado).fill(null);
    const G: Estado = {
      jogadores: Object.fromEntries(
        ctx.playOrder.map((id) => [id, { id, base: [], recursos: [], fogo: [], territorios: [], missoes: [], conquistas: [], secreta: null }]),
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
      mercado: { mecha: vagas(), piloto: vagas(), fogo: vagas(), melhoria: [null] },
      independentes: criarTerritorios(ctx.numPlayers, random.Shuffle),
      missao: null,
      promocao: null,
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
        const deck = random.Shuffle(criarConquistas(ctx.numPlayers, cores));
        for (const id of ctx.playOrder) G.jogadores[id]!.secreta = deck.pop() ?? null;
        G.conquistas = deck.splice(0, ctx.numPlayers + 1);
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
          defesa: { moves: { defender } },
          combate: { moves: { jogarFogo, passarFogo, recuperarFogo, usarHabilidade, escolherAlvo, interceptar } },
          promocao: { moves: { promoverPiloto } },
          reagrupamento: { moves: { anexar, reparar, descartar, encerrarTurno } },
        },
      },
    },
  },

  playerView: ({ G, ctx, playerID }) => visaoDoJogador(G, ctx.currentPlayer, playerID),
};
