import { useState, type ReactNode } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import piloto from '../assets/piloto.jpg';
import { nomeJogador, tamanhoMao, type Etapa } from '../jogo/MechaWars';
import {
  anulada, cartasPermitidas, especiais, fogoDoLado, forcaTotal, ladoQueAge, limiteFogo, outroLado, podeUsar, rankingsAtivos,
  recuperaveis, type Especial,
} from '../regras/combate';
import { REGRAS } from '../regras/config';
import { atendeRequisito, podeInvestir } from '../regras/missoes';
import type {
  Combate, Estado, FimDeJogo, Fogo, Jogador, JogadorId, Lado, LinhaMercado, MissaoAtiva, Unidade,
} from '../regras/tipos';
import { forcaUnidade, podeReceber, prontas, soma } from '../regras/unidades';
import { estrelas, estrelasDosTerritorios } from '../regras/vitoria';
import { Carta, CartaTerritorio, Estrelas, FichaUnidade, ItemConquista, ItemMissao, VagaVazia, Verso, type CartaDeMao } from './Cartas';
import { Ampliador } from './Ampliar';

export interface PropsMesa {
  novaPartida: () => void;
}
type Props = BoardProps<Estado> & PropsMesa;

const FASES = ['Preparação', 'Recursos', 'Ação', 'Reagrupamento'];
const faseDaEtapa = (etapa: Etapa | 'selecao'): number =>
  etapa === 'preparacao' ? 0 : etapa === 'reagrupamento' ? 3 : etapa === 'selecao' ? -1 : 2;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Quem precisa agir agora: o jogador do turno ou quem está defendendo. */
const quemAge = ({ ctx }: Props): JogadorId =>
  ctx.activePlayers ? Object.keys(ctx.activePlayers)[0]! : ctx.currentPlayer;

export function Mesa(props: Props) {
  const { ctx, playerID, novaPartida } = props;
  const ator = quemAge(props);
  const etapa = (ctx.activePlayers?.[ator] ?? 'selecao') as Etapa | 'selecao';
  const fim = ctx.gameover as FimDeJogo | undefined;

  // Há uma Mesa montada por jogador (ver App); só uma aparece por vez.
  if (playerID !== (fim ? '0' : ator)) return null;

  const turno = ctx.phase === 'guerra' ? ctx.turn - ctx.numPlayers : 0;
  return (
    <div className="mesa">
      <header>
        <h1>Mecha <span>Wars</span></h1>
        {turno > 0 && !fim ? (
          <ol className="fases" aria-label={`Turno ${turno}`}>
            {FASES.map((fase, i) => (
              <li key={fase} aria-current={faseDaEtapa(etapa) === i ? 'step' : undefined}>{fase}</li>
            ))}
          </ol>
        ) : <p>{fim ? 'Fim da guerra' : 'Seleção inicial'}</p>}
        <button className="discreto" onClick={novaPartida}>Menu</button>
      </header>
      <Ampliador>{fim
        ? <Fim {...props} fim={fim} />
        : <Vez {...props} ator={ator} etapa={etapa} />}</Ampliador>
    </div>
  );
}

function Vez(props: Props & { ator: JogadorId; etapa: Etapa | 'selecao' }) {
  const { G, etapa } = props;
  // Volta a ser falso quando a vez passa, porque a Mesa deste jogador sai da tela.
  const [revelado, setRevelado] = useState(false);
  // Defender um território independente ou uma Missão só usa cartas já abertas na mesa.
  const semSegredo = etapa === 'combate' && G.combate?.fogoDefesa != null && ladoQueAge(G.combate) === 'defesa';
  return (
    <Turno
      key={etapa}
      {...props}
      visivel={revelado || semSegredo}
      revelar={() => setRevelado(true)}
    />
  );
}

interface PropsTurno extends Props {
  ator: JogadorId;
  etapa: Etapa | 'selecao';
  visivel: boolean;
  revelar: () => void;
}

/** Uma etapa do turno. A seleção de cartas vive aqui e se perde ao mudar de etapa. */
function Turno({ G, ctx, moves, ator, etapa, visivel, revelar }: PropsTurno) {
  const [sel, setSel] = useState<string[]>([]);
  /** Escolhendo as unidades que vão à Missão. */
  const [emMissao, setEmMissao] = useState(false);
  /** Habilidade de Ranking que vai no lugar do disparo. */
  const [especial, setEspecial] = useState<Especial | null>(null);
  const eu = G.jogadores[ator]!;
  const alternar = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const marcado = (id: string) => sel.includes(id);
  /** Faz a jogada e limpa a seleção. */
  const jogar = (nome: string, ...args: unknown[]) => { moves[nome]!(...args); setSel([]); setEspecial(null); };

  const noMercado = <T extends { id: string; nivel: number }>(vagas: (T | null)[]) =>
    vagas.filter((c): c is T => c !== null && marcado(c.id));
  const pedido = {
    mechas: noMercado(G.mercado.mecha).map((c) => c.id),
    pilotos: noMercado(G.mercado.piloto).map((c) => c.id),
    fogo: noMercado(G.mercado.fogo).map((c) => c.id),
  };
  const melhoria = G.mercado.melhoria.find((m) => m && marcado(m.id)) ?? null;
  const custo = (melhoria?.custo ?? 0) + soma([
    ...noMercado<CartaNivel>(G.mercado.mecha), ...noMercado<CartaNivel>(G.mercado.piloto),
    ...noMercado<CartaNivel>(G.mercado.fogo)]);
  const pagamento = visivel ? eu.recursos.filter((r) => marcado(r.id)) : [];
  const pago = pagamento.reduce((t, r) => t + r.valor, 0);
  const minhasUnidades = eu.base.filter((u) => marcado(u.id));
  const danos = eu.base.flatMap((u) => u.danos).filter((d) => marcado(d.id));
  const excesso = Math.max(0, tamanhoMao(eu) - REGRAS.limiteMao);
  const podeAtacar = visivel && etapa === 'acao' && prontas(eu).length > 0 && eu.fogo.length > 0;

  const missao = G.missao?.carta;
  const aptas = missao ? prontas(eu).filter((u) => atendeRequisito(missao, u)) : [];
  const podeTentarMissao = podeAtacar && custo === 0 && !emMissao && aptas.length > 0;
  const trocarModo = (ligar: boolean) => { setSel([]); setEmMissao(ligar); };

  /** Dois cliques: primeiro quem cede o Piloto, depois o Mecha que o recebe. */
  const organizar = (u: Unidade) => {
    const origem = minhasUnidades[0];
    if (!origem) { if (u.piloto && !u.exposto) alternar(u.id); return; }
    if (origem.id === u.id) alternar(u.id);
    else if (u.mecha) jogar('anexar', origem.id, u.id);
  };
  const cliqueNaUnidade = (u: Unidade): (() => void) | undefined => {
    if (!visivel) return undefined;
    if (etapa === 'preparacao' || etapa === 'reagrupamento') return () => organizar(u);
    if (etapa === 'promocao') return G.promocao!.unidadeIds.includes(u.id) ? () => jogar('promoverPiloto', u.id) : undefined;
    if (emMissao) return aptas.includes(u) ? () => alternar(u.id) : undefined;
    // Ao comprar uma Melhoria, o clique escolhe o Mecha que a recebe (um por vez).
    if (etapa === 'acao' && melhoria && u.mecha) {
      return () => setSel((s) => [...s.filter((id) => !eu.base.some((x) => x.id === id)), u.id]);
    }
    const escolhendo = etapa === 'ataque' || etapa === 'defesa';
    return escolhendo && prontas(eu).some((p) => p.id === u.id) ? () => alternar(u.id) : undefined;
  };
  // No combate, a munição aparece na arena; ali embaixo ficam só os Recursos.
  const mao: CartaDeMao[] = G.combate ? eu.recursos : [...eu.recursos, ...eu.fogo];
  /** Quem controla um território independente ou uma Missão usa cartas da mesa; sua mão continua oculta. */
  const maoVisivel = visivel && !(G.combate?.fogoDefesa && ladoQueAge(G.combate) === 'defesa');

  // ---------- O que fazer agora ----------
  let titulo: string;
  let texto: ReactNode;
  let acoes: ReactNode = null;

  if (!visivel) {
    titulo = `Vez da ${nomeJogador(ator)}`;
    texto = 'Passe o aparelho. As cartas da mão só aparecem depois do toque no botão.';
    acoes = <button className="principal" onClick={revelar}>Mostrar minhas cartas</button>;
  } else if (etapa === 'selecao') {
    titulo = 'Monte seu exército';
    texto = `Toque nas cartas do mercado. Você tem ${REGRAS.pontosIniciais} pontos e usou ${custo}. ` +
      'Cada Mecha precisa de um Piloto, e cada Mecha no ataque exige uma carta de Poder de Fogo na mão.';
    acoes = (
      <button className="principal" disabled={custo > REGRAS.pontosIniciais} onClick={() => jogar('confirmarSelecao', pedido)}>
        Confirmar exército
      </button>
    );
  } else if (etapa === 'preparacao') {
    titulo = 'Prepare suas unidades';
    texto = minhasUnidades[0]
      ? 'Agora toque no Mecha que vai receber o Piloto.'
      : 'Toque em um Piloto e depois em um Mecha para anexar ou trocar. Se quiser, troque 1 carta do mercado.';
    acoes = <button className="principal" onClick={() => jogar('receberRecursos')}>
      Receber {plural(1 + estrelasDosTerritorios(eu), 'Recurso', 'Recursos')}</button>;
  } else if (etapa === 'acao' && emMissao && missao) {
    const forca = minhasUnidades.reduce((t, u) => t + forcaUnidade(u, 'ataque'), 0);
    titulo = `Missão ${missao.nome}`;
    texto = `${missao.texto} Toque nas unidades que vão. Cada Mecha exige 1 Poder de Fogo na mão, e você tem ${eu.fogo.length}. ` +
      `Defesa: ${missao.unidades} unidades e ${missao.fogo} Poder de Fogo. Força escolhida: ${forca}.`;
    acoes = <>
      <button className="principal" disabled={!podeInvestir(missao, minhasUnidades) || sel.length > eu.fogo.length}
        onClick={() => jogar('investirEmMissao', sel)}>Iniciar missão</button>
      <button onClick={() => trocarModo(false)}>Voltar</button>
    </>;
  } else if (etapa === 'acao') {
    titulo = 'Escolha 1 ação';
    texto = melhoria && !minhasUnidades[0]
      ? `${melhoria.nome}: ${melhoria.texto} Toque no Mecha da sua Base que vai recebê-la.`
      : custo > 0
      ? `Compra: custo ${custo}, pagamento ${pago}. Marque Recursos na sua mão até cobrir o custo.`
      : podeAtacar
        ? 'Compre no mercado, ataque um território, tente a missão ou invista.'
        : 'Compre no mercado ou invista. Para atacar, você precisa de uma unidade pronta e de Poder de Fogo na mão.';
    acoes = <>
      <button className="principal" disabled={custo === 0 || pago < custo || (melhoria !== null && !minhasUnidades[0])}
        onClick={() => jogar('comprarNoMercado', pedido, pagamento.map((r) => r.id),
          melhoria ? { id: melhoria.id, unidadeId: minhasUnidades[0]!.id } : undefined)}>Comprar</button>
      <button onClick={() => jogar('investir')}>Investir</button>
    </>;
  } else if (etapa === 'investimento') {
    titulo = 'Investimentos';
    texto = 'Escolha 1 carta para a sua mão. A outra volta ao topo do deck.';
    acoes = G.investimento?.map((r) => (
      <Carta key={r.id} carta={r} aoClicar={() => jogar('escolherInvestimento', r.id)} />
    ));
  } else if (etapa === 'ataque') {
    const alvo = territorioAlvo(G);
    const vistos = G.reconhecimento ?? [];
    const forca = minhasUnidades.reduce((t, u) => t + forcaUnidade(u, 'ataque'), 0);
    const limite = Math.min(eu.fogo.length, prontas(eu).length);
    titulo = `Reconhecimento: ${alvo?.nome ?? ''}`;
    texto = <>
      {G.alvo?.dono === null
        ? `A defesa terá estes Mechas, mais o nível ${alvo?.nivel} do território e Pilotos desconhecidos. `
        : `Estes Mechas estão no topo do deck. Quem defende são as unidades da ${nomeJogador(G.alvo?.dono ?? '0')}. `}
      Escolha até {plural(limite, 'unidade', 'unidades')}. Força escolhida: {forca}.
    </>;
    acoes = <>
      {vistos.map((m) => <Carta key={m.id} carta={m} />)}
      <button className="principal" disabled={sel.length === 0 || sel.length > eu.fogo.length}
        onClick={() => jogar('atacar', sel)}>Atacar</button>
      <button onClick={() => jogar('recuar')}>Recuar e perder a ação</button>
    </>;
  } else if (etapa === 'defesa') {
    const forca = G.atacantes.reduce((t, u) => t + forcaUnidade(u, 'ataque'), 0);
    const minha = minhasUnidades.reduce((t, u) => t + forcaUnidade(u, 'defesa'), 0) + (territorioAlvo(G)?.nivel ?? 0);
    titulo = `Defenda ${territorioAlvo(G)?.nome ?? ''}`;
    texto = `A ${nomeJogador(ctx.currentPlayer)} ataca com força ${forca}. Sua defesa, com o território: ${minha}.`;
    acoes = <>
      <button className="principal" disabled={sel.length === 0} onClick={() => jogar('defender', sel)}>Defender</button>
      <button onClick={() => jogar('defender', [])}>Entregar o território</button>
    </>;
  } else if (etapa === 'promocao') {
    const { carta } = G.promocao!;
    titulo = 'Vitória: promova um Piloto';
    texto = `Ranking ${carta.nome}: ${carta.texto} Toque na unidade do Piloto que vai receber a carta.`;
    acoes = <Carta carta={carta} />;
  } else if (etapa === 'combate' && G.combate!.disparo) {
    const { carta, alvoId } = G.combate!.disparo;
    const alvo = alvoId && G.combate!.unidades[ladoQueAge(G.combate!)].find((u) => u.id === alvoId);
    titulo = alvo ? 'Interceptar?' : 'Liderança: escolha o alvo';
    texto = alvo
      ? `Um Poder de Fogo ${carta.nivel} vai atingir ${alvo.mecha!.nome}. Toque em uma carta sua para descartá-la e anular o disparo, ou aceite o Dano.`
      : `O adversário jogou um Poder de Fogo ${carta.nivel}. Toque na sua unidade que vai recebê-lo.`;
    acoes = <>
      <Carta carta={carta} />
      {alvo && <button onClick={() => jogar('interceptar', null)}>Aceitar o Dano</button>}
    </>;
  } else if (etapa === 'combate' && especial) {
    titulo = especial.nome;
    texto = sel.length < especial.custo
      ? `Marque ${plural(especial.custo, 'carta', 'cartas')} de Poder de Fogo de qualquer valor. Marcadas: ${sel.length}.`
      : 'Agora toque no alvo inimigo.';
    acoes = <button onClick={() => { setSel([]); setEspecial(null); }}>Cancelar</button>;
  } else if (etapa === 'combate') {
    const lideranca = rankingsAtivos(G.combate!, outroLado(G.combate!.vez), 'lideranca') > 0;
    titulo = G.combate!.vez === 'ataque' ? 'Seu disparo no ataque' : 'Seu disparo na defesa';
    texto = sel.length > 0
      ? (lideranca ? 'Toque em qualquer inimigo para disparar. A Liderança do adversário escolhe o alvo.' : 'Agora toque no alvo inimigo.')
      : G.combate!.previos.length > 0
      ? 'Alcance aprimorado: jogue 1 carta antes de o combate começar, ou passe.'
      : G.combate!.rajada
      ? 'Cadência aprimorada: continue com cartas de valor 5 ou menor, ou encerre a sequência.'
      : `${G.combate!.fogoDefesa && G.combate!.vez === 'defesa' ? `A ${nomeJogador(ator)} controla a defesa ${G.combate!.missao ? 'da missão' : 'do território'}. ` : ''}` +
        'Escolha uma carta de Poder de Fogo, ou passe. O combate termina quando os dois lados passam em seguida.';
    acoes = <>
      {especiais(G, G.combate!, G.combate!.vez).map((e) => (
        <button key={e.efeito + e.unidadeId} onClick={() => { setSel([]); setEspecial(e); }}>{e.nome}</button>
      ))}
      <button onClick={() => jogar('passarFogo')}>{G.combate!.rajada ? 'Encerrar sequência' : 'Passar'}</button>
    </>;
  } else {
    const r = G.ultimoCombate;
    titulo = !r ? 'Reagrupe suas forças'
      : r.semDefesa ? `${r.local} foi entregue sem combate`
      : `${r.missao ? (r.conquistado ? 'Missão cumprida' : 'Missão fracassada') : r.conquistado ? 'Território conquistado' : 'Ataque fracassado'}: ${r.forcaAtaque} a ${r.forcaDefesa}`;
    texto = excesso > 0
      ? `Sua mão tem ${tamanhoMao(eu)} cartas. Marque e descarte ${excesso}.`
      : danos.length > 0
        ? `Reparo: custo ${soma(danos)}, pagamento ${pago}. Marque Recursos na sua mão.`
        : 'Você pode reparar Danos, trocar Pilotos ou encerrar o turno.';
    const naMao = [...eu.recursos, ...eu.fogo].filter((c) => marcado(c.id)).map((c) => c.id);
    acoes = <>
      {danos.length > 0 && <button disabled={pago < soma(danos)}
        onClick={() => jogar('reparar', danos.map((d) => d.id), pagamento.map((r) => r.id))}>Reparar</button>}
      {excesso > 0 && <button className="principal" disabled={naMao.length === 0 || naMao.length > excesso || danos.length > 0}
        onClick={() => jogar('descartar', naMao)}>Descartar</button>}
      {excesso === 0 && <button className="principal" onClick={() => jogar('encerrarTurno')}>Encerrar turno</button>}
    </>;
  }

  const clicarCarta = (c: CartaDeMao): (() => void) | undefined => {
    if (etapa === 'acao' && !emMissao && c.tipo === 'recurso') return () => alternar(c.id);
    if (etapa === 'reagrupamento' && (c.tipo === 'recurso' || excesso > 0)) return () => alternar(c.id);
    return undefined;
  };

  return (
    <>
      <section className={`comando${visivel ? '' : ' passagem'}`} aria-live="polite">
        {!visivel && <img src={piloto} alt="" />}
        <div><h2>{titulo}</h2><p>{texto}</p></div>
        <div className="acoes">{acoes}</div>
      </section>

      {G.novasConquistas.length > 0 && (
        <ul className="avisos">
          {G.novasConquistas.map(({ jogador, conquista }) => (
            <li key={conquista.id}><Estrelas n={1} /> {nomeJogador(jogador)} cumpriu a Conquista: {conquista.texto}.</li>
          ))}
        </ul>
      )}

      {G.combate ? (
        <Arena G={G} combate={G.combate} ativo={visivel} sel={sel} especial={especial}
          escolherCarta={(id) => {
            if (G.combate!.disparo) jogar('interceptar', id);
            else if (!especial) setSel((s) => (s[0] === id ? [] : [id]));
            else setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-especial.custo)));
          }}
          recuperar={(id) => jogar('recuperarFogo', id)}
          mirar={(alvoId) => {
            if (G.combate!.disparo) jogar('escolherAlvo', alvoId);
            else if (especial) jogar('usarHabilidade', especial.efeito, especial.unidadeId, alvoId, sel);
            else jogar('jogarFogo', sel[0], alvoId);
          }} />
      ) : (
        <div className="centro">
          {etapa !== 'selecao' && (
            <section>
              <h3>Territórios independentes</h3>
              <div className="territorios">
                {G.independentes.length === 0 && <p>Todos foram conquistados.</p>}
                {G.independentes.map((t) => (
                  <CartaTerritorio key={t.id} carta={t}>
                    {podeAtacar && custo === 0 && !emMissao && (
                      <button onClick={() => jogar('reconhecer', { territorioId: t.id, dono: null })}>Atacar</button>
                    )}
                  </CartaTerritorio>
                ))}
              </div>
              <h3>Missão ativa <small>1 carta do Acervo é revelada por turno</small></h3>
              {G.missao ? <PainelMissao missao={G.missao}>
                {podeTentarMissao && <button onClick={() => trocarModo(true)}>Tentar a missão</button>}
              </PainelMissao> : <p>Não há mais missões.</p>}
              <h3>Conquistas comuns <small>1 estrela para quem cumprir primeiro</small></h3>
              <div className="conquistas">
                {G.conquistas.length === 0 && <p>Todas foram cumpridas.</p>}
                {G.conquistas.map((c) => <ItemConquista key={c.id} carta={c} />)}
              </div>
            </section>
          )}
          <Mercado G={G} marcado={marcado}
            clicar={visivel && (etapa === 'selecao' || (etapa === 'acao' && !emMissao)) ? alternar : undefined}
            comprarMelhoria={visivel && etapa === 'acao' && !emMissao && eu.base.some((u) => u.mecha) ? alternar : undefined}
            trocar={visivel && etapa === 'preparacao' && !G.mercadoRenovado
              ? (linha, id) => jogar('renovarMercado', linha, id) : undefined} />
        </div>
      )}

      <section className="minha-area">
        <h3>{nomeJogador(ator)} <Placar jogador={eu} /></h3>
        <Territorios jogador={eu} />
        <Conquistas jogador={eu} mostrarSecreta={maoVisivel} />
        <div className="unidades">
          {eu.base.length === 0 && <p>Nenhuma unidade na Base.</p>}
          {eu.base.map((u) => (
            <FichaUnidade key={u.id} unidade={u} marcada={marcado(u.id)}
              aoClicar={cliqueNaUnidade(u)}
              danosMarcados={sel}
              aoClicarDano={visivel && etapa === 'reagrupamento' ? alternar : undefined} />
          ))}
        </div>
        <h3>Mão <small>{tamanhoMao(eu)} de {REGRAS.limiteMao}</small></h3>
        <div className="mao">
          {!maoVisivel && <MaoOculta jogador={eu} />}
          {maoVisivel && mao.length === 0 && <p>{G.combate ? 'Sem Recursos na mão.' : 'Sua mão está vazia.'}</p>}
          {maoVisivel && mao.map((c) => (
            <Carta key={c.id} carta={c} marcada={marcado(c.id)} aoClicar={clicarCarta(c)} />
          ))}
        </div>
      </section>

      <section className="rivais">
        {ctx.playOrder.filter((id) => id !== ator).map((id) => {
          const rival = G.jogadores[id]!;
          return (
            <div key={id} className="rival">
              <h3>{nomeJogador(id)} <Placar jogador={rival} /></h3>
              <Territorios jogador={rival} atacar={podeAtacar && custo === 0 && !emMissao
                ? (territorioId) => jogar('reconhecer', { territorioId, dono: id }) : undefined} />
              <Conquistas jogador={rival} mostrarSecreta={false} />
              <div className="unidades">
                {rival.base.map((u) => <FichaUnidade key={u.id} unidade={u} />)}
              </div>
              <div className="mao"><MaoOculta jogador={rival} /></div>
            </div>
          );
        })}
      </section>
      <Registro linhas={G.registro} />
    </>
  );
}

type CartaNivel = { id: string; nivel: number };

const territorioAlvo = (G: Estado) => {
  const { alvo } = G;
  if (!alvo) return undefined;
  return alvo.dono === null
    ? G.independentes.find((t) => t.id === alvo.territorioId)
    : G.jogadores[alvo.dono]!.territorios.find((t) => t.carta.id === alvo.territorioId)?.carta;
};

const Placar = ({ jogador }: { jogador: Jogador }) => (
  <small className="placar">{estrelas(jogador)} de {REGRAS.estrelasParaVencer} <span aria-hidden="true">★</span></small>
);

const MaoOculta = ({ jogador }: { jogador: Jogador }) => <>
  {tamanhoMao(jogador) === 0 && <p>Mão vazia.</p>}
  {jogador.recursos.length > 0 && <Verso tipo="recurso" quantidade={jogador.recursos.length} nome="Recursos" />}
  {jogador.fogo.length > 0 && <Verso tipo="fogo" quantidade={jogador.fogo.length} nome="Poder de Fogo" />}
</>;

function Territorios({ jogador, atacar }: {
  jogador: Jogador; atacar?: ((id: string) => void) | undefined;
}) {
  if (jogador.territorios.length === 0) return null;
  return (
    <div className="territorios">
      {jogador.territorios.map(({ carta, protecao }) => (
        <CartaTerritorio key={carta.id} carta={carta} protegido={protecao > 0}>
          {atacar && protecao === 0 && <button onClick={() => atacar(carta.id)}>Atacar</button>}
        </CartaTerritorio>
      ))}
    </div>
  );
}

function Conquistas({ jogador, mostrarSecreta }: { jogador: Jogador; mostrarSecreta: boolean }) {
  const { conquistas, missoes, secreta } = jogador;
  if (conquistas.length === 0 && missoes.length === 0 && !secreta) return null;
  return (
    <div className="conquistas">
      {secreta && (
        <ItemConquista carta={mostrarSecreta ? secreta : 'oculta'}
          rotulo={mostrarSecreta ? 'Seu objetivo secreto' : 'Objetivo secreto'} />
      )}
      {missoes.map((m) => <ItemMissao key={m.id} carta={m} rotulo="Missão cumprida" />)}
      {conquistas.map((c) => <ItemConquista key={c.id} carta={c} rotulo="Cumprida: +1 estrela" />)}
    </div>
  );
}

/** Missão ativa com o Acervo: cartas reveladas e quantas seguem ocultas. */
function PainelMissao({ missao, children }: { missao: MissaoAtiva; children: ReactNode }) {
  const abertas = missao.acervo.flatMap((c) => (c.revelada && c.carta ? [c.carta] : []));
  const ocultas = missao.acervo.length - abertas.length;
  return (
    <div className="missao-ativa">
      <ItemMissao carta={missao.carta} />
      <div className="mao">
        {ocultas > 0 && <Verso tipo="missao" quantidade={ocultas} nome="Ocultas" />}
        {abertas.map((c) => <Carta key={c.id} carta={c} />)}
      </div>
      {children}
    </div>
  );
}

function Mercado({ G, marcado, clicar, comprarMelhoria, trocar }: {
  G: Estado;
  marcado: (id: string) => boolean;
  clicar?: ((id: string) => void) | undefined;
  comprarMelhoria?: ((id: string) => void) | undefined;
  trocar?: ((linha: LinhaMercado, id: string) => void) | undefined;
}) {
  const melhoria = G.mercado.melhoria[0];
  return (
    <section>
      <h3>Mercado</h3>
      {(['mecha', 'piloto', 'fogo'] as const).map((linha) => (
        <div className="mercado-linha" key={linha}>
          <Verso tipo={linha} quantidade={G.pilhas[linha].deck.length} nome="No deck" />
          {(G.mercado[linha] as (CartaDeMao | null)[]).map((c, i) => c ? (
            <Carta key={c.id} carta={c} marcada={marcado(c.id)} aoClicar={clicar && (() => clicar(c.id))}>
              {trocar && <button className="trocar" onClick={() => trocar(linha, c.id)}>Trocar</button>}
            </Carta>
          ) : <VagaVazia key={i} />)}
        </div>
      ))}
      <div className="mercado-linha">
        <Verso tipo="melhoria" quantidade={G.pilhas.melhoria.deck.length} nome="No deck" />
        {melhoria ? <>
          <Carta carta={melhoria} marcada={marcado(melhoria.id)} aoClicar={comprarMelhoria && (() => comprarMelhoria(melhoria.id))}>
            {trocar && <button className="trocar" onClick={() => trocar('melhoria', melhoria.id)}>Trocar</button>}
          </Carta>
          <p className="efeito">{melhoria.texto}</p>
        </> : <VagaVazia />}
      </div>
    </section>
  );
}

function Arena({ G, combate, ativo, sel, especial, escolherCarta, recuperar, mirar }: {
  G: Estado;
  combate: Combate;
  ativo: boolean;
  sel: string[];
  especial: Especial | null;
  escolherCarta: (id: string) => void;
  recuperar: (id: string) => void;
  mirar: (alvoId: string) => void;
}) {
  const { disparo } = combate;
  const vez = ladoQueAge(combate);
  const limite = limiteFogo(combate, vez);
  const restantes = cartasPermitidas(combate, vez);
  const cartas: Fogo[] = ativo ? fogoDoLado(G, combate, vez) : [];
  const escolhida = cartas.find((f) => f.id === sel[0]);
  const devolviveis = ativo ? recuperaveis(G, combate, vez) : [];
  const interceptando = disparo !== null && disparo.alvoId !== null;
  const podeEscolher = (f: Fogo) => interceptando || (disparo === null && (especial !== null || podeUsar(combate, f)));
  // Contra a Liderança, tocar em qualquer inimigo dispara; o adversário escolhe quem recebe.
  const ehAlvo = (lado: Lado, u: Unidade): boolean => {
    if (!ativo || interceptando) return false;
    if (disparo) return lado === vez && podeReceber(u, disparo.carta);
    if (lado === vez) return false;
    if (especial) return sel.length === especial.custo && especial.alvos.includes(u.id);
    return escolhida !== undefined && podeReceber(u, escolhida);
  };
  return (
    <section className="arena">
      {(['ataque', 'defesa'] as const).map((lado) => (
        <div key={lado} className={`lado${vez === lado ? ' na-vez' : ''}`}>
          <h3>{lado === 'ataque' ? 'Ataque' : 'Defesa'} <small>{nomeJogador(combate.jogadores[lado])}</small></h3>
          <p className="forca">{forcaTotal(combate, lado)}</p>
          {lado === 'defesa' && combate.territorio && <CartaTerritorio carta={combate.territorio} />}
          {lado === 'defesa' && combate.missao && <ItemMissao carta={combate.missao} />}
          <div className="unidades">
            {combate.unidades[lado].length === 0 && <p>Sem unidades.</p>}
            {combate.unidades[lado].map((u) => (
              <FichaUnidade key={u.id} unidade={{ ...u, destacada: false }} lado={lado} marcada={disparo?.alvoId === u.id} anulada={anulada(combate, lado, u)}
                aoClicar={ehAlvo(lado, u) ? () => mirar(u.id) : undefined} />
            ))}
          </div>
        </div>
      ))}
      <div className="municao">
        <h3>Poder de Fogo <small>{restantes < Infinity && `${plural(restantes, 'carta restante', 'cartas restantes')}, `}{interceptando || especial ? 'qualquer nível' : combate.rajada ? 'até nível 5' : limite === Infinity ? 'qualquer nível' : `até nível ${limite}`}</small></h3>
        <div className="mao">
          {!ativo && <p>Cartas ocultas.</p>}
          {cartas.map((f) => (
            <Carta key={f.id} carta={f} marcada={sel.includes(f.id)} desativada={!podeEscolher(f)}
              aoClicar={() => escolherCarta(f.id)} />
          ))}
        </div>
        {devolviveis.length > 0 && <>
          <h3>Corpo a corpo <small>recupere 1 carta que você jogou</small></h3>
          <div className="mao">
            {devolviveis.map((f) => (
              <Carta key={f.id} carta={f}>
                <button className="trocar" onClick={() => recuperar(f.id)}>Recuperar</button>
              </Carta>
            ))}
          </div>
        </>}
      </div>
    </section>
  );
}

function Registro({ linhas }: { linhas: string[] }) {
  return (
    <details className="registro">
      <summary>Registro da partida</summary>
      <ol reversed>{linhas.toReversed().map((l, i) => <li key={linhas.length - i}>{l}</li>)}</ol>
    </details>
  );
}

function Fim({ G, ctx, fim, novaPartida }: Props & { fim: FimDeJogo }) {
  const nomes = fim.vencedores.map(nomeJogador).join(' e ');
  return (
    <>
      <section className="comando passagem">
        <img src={piloto} alt="" />
        <div>
          <h2>{fim.vencedores.length > 1 ? `Empate: ${nomes}` : `Vitória da ${nomes}`}</h2>
          <p>{fim.motivo === 'estrelas'
            ? `A partida terminou com ${REGRAS.estrelasParaVencer} estrelas ou mais.`
            : 'Todos os territórios foram conquistados.'}</p>
        </div>
        <div className="acoes"><button className="principal" onClick={novaPartida}>Nova partida</button></div>
      </section>
      <section className="rivais">
        {ctx.playOrder.map((id) => (
          <div key={id} className="rival">
            <h3>{nomeJogador(id)} <Estrelas n={estrelas(G.jogadores[id]!)} /></h3>
            <Territorios jogador={G.jogadores[id]!} />
            <Conquistas jogador={{ ...G.jogadores[id]!, secreta: null }} mostrarSecreta={false} />
          </div>
        ))}
      </section>
      <Registro linhas={G.registro} />
    </>
  );
}
