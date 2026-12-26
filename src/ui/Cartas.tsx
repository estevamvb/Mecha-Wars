import type { ReactNode } from 'react';
import type { Arma, Conquista, Fogo, Lado, Mecha, Melhoria, Missao, Piloto, Ranking, Recurso, Territorio, Unidade } from '../regras/tipos';
import { bonusEspecialidade, ehUnidadeDeCombate, forcaUnidade, mesmaArma, resistencia, soma } from '../regras/unidades';
import { BotaoAmpliar, useAmpliar, urlCarta, urlIcone, type Figura } from './Ampliar';

/** Descrição do desenho de cada ícone; o manual não dá nomes às armas. */
const NOME_ARMA: Record<Arma, string> = {
  municao: 'Munição', labareda: 'Labareda', explosao: 'Explosão', impacto: 'Impacto',
  meteoro: 'Meteoro', misseis: 'Mísseis', metralhadora: 'Metralhadora', lanca: 'Lança', canhao: 'Canhão',
};

const Armas = ({ armas, destaque }: { armas: Arma[]; destaque?: Arma | undefined }) => (
  <span className="armas">
    {armas.map((a) => (
      <img key={a} src={urlIcone(a)} alt={NOME_ARMA[a]} title={NOME_ARMA[a]} className={destaque && mesmaArma(a, destaque) ? 'combina' : ''} />
    ))}
  </span>
);

export const Estrelas = ({ n }: { n: number }) => (
  <span className="estrelas" role="img" aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`}>{'★'.repeat(n)}</span>
);

export type CartaDeMao = Mecha | Piloto | Fogo | Recurso;
type CartaVisivel = CartaDeMao | Melhoria | Ranking;

const TITULO = { mecha: 'Mecha', piloto: 'Piloto', fogo: 'Poder de Fogo', recurso: 'Recurso', melhoria: 'Melhoria', ranking: 'Ranking' } as const;
const numeroDe = (c: CartaVisivel) =>
  c.tipo === 'recurso' ? c.valor : c.tipo === 'melhoria' ? `$${c.custo}` : c.tipo === 'ranking' ? '' : c.nivel;
const nomeDe = (c: CartaVisivel) => ('nome' in c ? c.nome : TITULO[c.tipo]);
const armasDe = (c: CartaVisivel): Arma[] =>
  c.tipo === 'mecha' ? c.armas : c.tipo === 'piloto' ? [c.especialidade] : [];

const figura = (c: CartaVisivel): Figura => ({
  imagem: c.imagem,
  descricao: c.tipo === 'melhoria' ? `Melhoria ${c.nome}, custo ${c.custo}`
    : c.tipo === 'ranking' ? `Ranking ${c.nome}`
    : 'nome' in c ? `${TITULO[c.tipo]} ${c.nome}, nível ${c.nivel}` : `${TITULO[c.tipo]} ${numeroDe(c)}`,
  ...('texto' in c && { regra: `${c.nome}: ${c.texto}` }),
});

const Arte = ({ imagem }: { imagem: string }) => (
  <img className="arte" src={urlCarta(imagem)} alt="" width={600} height={829} loading="lazy" decoding="async" />
);

export function Carta({ carta, marcada = false, aoClicar, desativada = false, children }: {
  carta: CartaVisivel;
  marcada?: boolean;
  aoClicar?: (() => void) | undefined;
  desativada?: boolean;
  children?: ReactNode;
}) {
  const armas = armasDe(carta);
  return (
    <div className={`carta${marcada ? ' marcada' : ''}`}>
      <button
        className="carta-face"
        onClick={aoClicar}
        disabled={!aoClicar || desativada}
        aria-pressed={aoClicar ? marcada : undefined}
        aria-label={[figura(carta).descricao, ...armas.map((a) => NOME_ARMA[a])].join(', ')}
      >
        <Arte imagem={carta.imagem} />
        <span className="legenda"><b>{numeroDe(carta)}</b><span>{nomeDe(carta)}</span></span>
        {armas.length > 0 && <Armas armas={armas} />}
      </button>
      <BotaoAmpliar figuras={[figura(carta)]} />
      {children}
    </div>
  );
}

export const VagaVazia = () => <div className="carta vaga" aria-label="Vaga vazia" />;

export type TipoVerso = 'mecha' | 'piloto' | 'fogo' | 'recurso' | 'melhoria';

/** Pilha de cartas viradas para baixo, com a quantidade. */
export const Verso = ({ tipo, quantidade, nome }: { tipo: TipoVerso; quantidade: number; nome: string }) => (
  <div className="verso" role="img" aria-label={`${nome}: ${quantidade}`}>
    <Arte imagem={`verso-${tipo}`} />
    <span className="legenda"><b>{quantidade}</b><span>{nome}</span></span>
  </div>
);

export function CartaTerritorio({ carta, protegido = false, children }: {
  carta: Territorio;
  protegido?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`territorio cor-${carta.cor}`}>
      <Arte imagem={carta.imagem} />
      <BotaoAmpliar figuras={[{ imagem: carta.imagem, descricao: carta.nome }]} />
      <span className="legenda"><b>{carta.nivel}</b><Estrelas n={carta.estrelas} /></span>
      {protegido && <small>Protegido</small>}
      {children}
    </div>
  );
}

/** Conquista em linha: miniatura e texto, que na carta ficaria pequeno demais. */
export function ItemConquista({ carta, rotulo }: { carta: Conquista | 'oculta'; rotulo?: string }) {
  const ampliar = useAmpliar();
  if (carta === 'oculta') {
    return <div className="conquista"><Arte imagem="verso-conquista" /><span>{rotulo}</span></div>;
  }
  return (
    <button className="conquista" onClick={() => ampliar([{ imagem: carta.imagem, descricao: `Conquista: ${carta.texto}` }])}>
      <Arte imagem={carta.imagem} />
      <span>{rotulo && <small>{rotulo}</small>}{carta.texto}</span>
    </button>
  );
}

/** As cartas "Vitória de Combate" que o Império acumulou. */
export function ItemVitoriasDeCombate({ n }: { n: number }) {
  const ampliar = useAmpliar();
  const carta = { imagem: 'conquista-vitoria-de-combate', descricao: 'Vitória de Combate: 1 estrela para o Império' };
  return (
    <button className="conquista" onClick={() => ampliar([carta])}>
      <Arte imagem={carta.imagem} />
      <span>Vitórias de Combate <Estrelas n={n} /></span>
    </button>
  );
}

/** Missão em linha: miniatura, regra em texto e recompensa. */
export function ItemMissao({ carta, rotulo }: { carta: Missao; rotulo?: string }) {
  const ampliar = useAmpliar();
  const defesa = `Defesa: ${carta.unidades} Mechas com Piloto e ${carta.fogo} Poder de Fogo.`;
  return (
    <button className="conquista missao" onClick={() => ampliar([{
      imagem: carta.imagem, descricao: `Missão ${carta.nome}`, regra: `${carta.nome}: ${carta.texto} ${defesa}` }])}>
      <Arte imagem={carta.imagem} />
      <span>{rotulo && <small>{rotulo}</small>}{carta.nome} <Estrelas n={carta.estrelas} />
        {!rotulo && <small className="regra">{carta.texto} {defesa}</small>}</span>
    </button>
  );
}

export function FichaUnidade({ unidade: u, lado, marcada = false, anulada = false, aoClicar, danosMarcados = [], aoClicarDano }: {
  unidade: Unidade;
  /** Lado no combate, para as Táticas entrarem na força. */
  lado?: Lado | undefined;
  marcada?: boolean;
  /** Sob efeito do Feixe de P.E.M. inimigo. */
  anulada?: boolean;
  aoClicar?: (() => void) | undefined;
  danosMarcados?: string[];
  aoClicarDano?: ((id: string) => void) | undefined;
}) {
  const bonus = bonusEspecialidade(u);
  const combina = bonus > 0 ? u.piloto!.especialidade : undefined;
  const situacao =
    anulada ? 'Anulada por P.E.M.'
    : ehUnidadeDeCombate(u) ? `Força ${forcaUnidade(u, lado)}`
    : u.exposto ? 'Piloto exposto'
    : u.mecha ? 'Sem piloto'
    : 'Sem mecha';
  const rankings = u.piloto?.ranking ?? [];
  const parte = (c: Mecha | Piloto | null, falta: string) => c ? (
    <span className="parte">
      <Arte imagem={c.imagem} />
      <span className="legenda"><b>{c.nivel}</b><Armas armas={armasDe(c)} destaque={combina} /></span>
    </span>
  ) : <span className="parte falta">{falta}</span>;
  return (
    <div className={`unidade${marcada ? ' marcada' : ''}${u.destacada ? ' destacada' : ''}`}>
      <button className="unidade-face" onClick={aoClicar} disabled={!aoClicar} aria-pressed={aoClicar ? marcada : undefined}
        aria-label={[situacao, u.mecha && figura(u.mecha).descricao, u.piloto && figura(u.piloto).descricao,
          ...u.melhorias.map((m) => m.nome), ...rankings.map((r) => r.nome), u.destacada && 'Destacada'].filter(Boolean).join(', ')}>
        <strong>{situacao}{bonus > 0 && <em>bônus +{bonus}</em>}</strong>
        <span className="partes">{parte(u.mecha, 'Mecha')}{parte(u.piloto, 'Piloto')}</span>
        {u.melhorias.length > 0 && (
          <span className="instaladas">{u.melhorias.map((m) => <span key={m.id}>{m.nome}</span>)}</span>
        )}
        {rankings.length > 0 && (
          <span className="instaladas rankings">{rankings.map((r) => <span key={r.id}>{r.nome}</span>)}</span>
        )}
        {u.destacada && <small>Destacada</small>}
      </button>
      <BotaoAmpliar figuras={[u.mecha, u.piloto, ...u.melhorias, ...rankings].filter((c) => c !== null).map(figura)} />
      {u.danos.length > 0 && (
        <div className="danos">
          <small>Dano {soma(u.danos)} de {resistencia(u)}</small>
          {aoClicarDano && u.danos.map((d) => (
            <button
              key={d.id}
              className={danosMarcados.includes(d.id) ? 'marcada' : ''}
              aria-pressed={danosMarcados.includes(d.id)}
              aria-label={`Marcar dano ${d.nivel} para reparo`}
              onClick={() => aoClicarDano(d.id)}
            >
              {d.nivel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
