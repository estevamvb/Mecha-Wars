import type { ReactNode } from 'react';
import type {
  Arma, Fogo, Mecha, Piloto, Recurso, Territorio, Unidade,
} from '../regras/tipos';
import { bonusEspecialidade, ehUnidadeDeCombate, forcaUnidade, soma } from '../regras/unidades';

const NOME_ARMA: Record<Arma, string> = { balistica: 'Balística', energia: 'Energia', missil: 'Míssil' };

const TRACOS = {
  mecha: 'M9 3h6v3h4l2 3v5h-3v-3h-2v3l2 7h-4l-2-6-2 6H6l2-7v-3H6v3H3V9l2-3h4z',
  piloto: 'M12 3c-5 0-8 3.5-8 8v6l4 3h8l4-3v-6c0-4.5-3-8-8-8zM7 10h10v4l-2 1H9l-2-1z',
  fogo: 'M13 2 5 13h5l-2 9 10-13h-6z',
  recurso: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 4v1.5c1.6.3 2.7 1.2 3 2.5h-2.2c-.3-.5-.9-.8-1.8-.8-1 0-1.7.4-1.7 1 0 .7.8.9 2.2 1.2 1.9.4 3.7 1 3.7 3 0 1.6-1.3 2.7-3.2 3V19h-2v-1.6c-1.9-.3-3.1-1.3-3.3-2.9h2.3c.2.7.9 1.1 2 1.1s1.8-.4 1.8-1.1c0-.8-.9-1-2.3-1.3-1.8-.4-3.6-1-3.6-2.9 0-1.5 1.2-2.5 3.1-2.8V6z',
} as const;

const Icone = ({ tipo }: { tipo: keyof typeof TRACOS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d={TRACOS[tipo]} /></svg>
);

export const Estrelas = ({ n }: { n: number }) => (
  <span className="estrelas" role="img" aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`}>{'★'.repeat(n)}</span>
);

export type CartaDeMao = Mecha | Piloto | Fogo | Recurso;

const TITULO = { mecha: 'Mecha', piloto: 'Piloto', fogo: 'Poder de Fogo', recurso: 'Recurso' } as const;

export function Carta({ carta, marcada = false, aoClicar, desativada = false, children }: {
  carta: CartaDeMao;
  marcada?: boolean;
  aoClicar?: (() => void) | undefined;
  desativada?: boolean;
  children?: ReactNode;
}) {
  const numero = carta.tipo === 'recurso' ? carta.valor : carta.nivel;
  const detalhe =
    carta.tipo === 'mecha' ? carta.armas.map((a) => NOME_ARMA[a]).join(' + ')
    : carta.tipo === 'piloto' ? NOME_ARMA[carta.especialidade]
    : null;
  return (
    <div className={`carta carta-${carta.tipo}${marcada ? ' marcada' : ''}`}>
      <button
        className="carta-face"
        onClick={aoClicar}
        disabled={!aoClicar || desativada}
        aria-pressed={aoClicar ? marcada : undefined}
        aria-label={`${TITULO[carta.tipo]} ${numero}${detalhe ? `, ${detalhe}` : ''}`}
      >
        <b>{numero}</b>
        <Icone tipo={carta.tipo} />
        <span>{TITULO[carta.tipo]}</span>
        {detalhe && <small>{detalhe}</small>}
      </button>
      {children}
    </div>
  );
}

export const VagaVazia = () => <div className="carta vaga" aria-label="Vaga vazia" />;

export function CartaTerritorio({ carta, protegido = false, children }: {
  carta: Territorio;
  protegido?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`territorio cor-${carta.cor}`}>
      <b>{carta.nivel}</b>
      <div>
        <strong>{carta.nome}</strong>
        <Estrelas n={carta.estrelas} />
        {protegido && <small>Protegido</small>}
      </div>
      {children}
    </div>
  );
}

export function FichaUnidade({ unidade: u, marcada = false, aoClicar, danosMarcados = [], aoClicarDano }: {
  unidade: Unidade;
  marcada?: boolean;
  aoClicar?: (() => void) | undefined;
  danosMarcados?: string[];
  aoClicarDano?: ((id: string) => void) | undefined;
}) {
  const completa = ehUnidadeDeCombate(u);
  const bonus = bonusEspecialidade(u);
  const situacao =
    completa ? `Força ${forcaUnidade(u)}`
    : u.exposto ? 'Piloto exposto'
    : u.mecha ? 'Sem piloto'
    : 'Sem mecha';
  return (
    <div className={`unidade${marcada ? ' marcada' : ''}${u.destacada ? ' destacada' : ''}`}>
      <button className="unidade-face" onClick={aoClicar} disabled={!aoClicar} aria-pressed={aoClicar ? marcada : undefined}>
        <strong>{situacao}{u.destacada && ' · Destacada'}</strong>
        <span className={u.mecha ? 'parte' : 'parte falta'}>
          <Icone tipo="mecha" />
          {u.mecha ? <><b>{u.mecha.nivel}</b><small>{u.mecha.armas.map((a) => NOME_ARMA[a]).join(' + ')}</small></> : <small>vazio</small>}
        </span>
        <span className={u.piloto ? 'parte' : 'parte falta'}>
          <Icone tipo="piloto" />
          {u.piloto ? <><b>{u.piloto.nivel}</b><small>{NOME_ARMA[u.piloto.especialidade]}{bonus > 0 && ` +${bonus}`}</small></> : <small>vazio</small>}
        </span>
      </button>
      {u.danos.length > 0 && (
        <div className="danos">
          <small>Dano {soma(u.danos)} de {u.mecha!.nivel}</small>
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
