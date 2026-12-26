import { useMemo, useState } from 'react';
import { Client, type BoardProps } from 'boardgame.io/react';
import { Local } from 'boardgame.io/multiplayer';
import capa from '../assets/capa.jpg';
import { criarJogo } from '../jogo/MechaWars';
import type { Estado } from '../regras/tipos';
import { Mesa, type PropsMesa } from './Mesa';
import {
  chaveDaPartida, criarPartida, lerPartida, temArmazenamento, type PartidaSalva,
} from './salvamento';

export function App() {
  const [salva] = useState(lerPartida);
  const [partida, setPartida] = useState<PartidaSalva | null>(null);
  if (partida) {
    return (
      <PartidaLocal
        key={partida.id}
        partida={partida}
        novaPartida={() => setPartida(null)}
      />
    );
  }
  return (
    <Inicio
      salva={partida ?? salva ?? null}
      continuar={setPartida}
      iniciar={(n, imperio) => setPartida(criarPartida(n, imperio))}
    />
  );
}

function Inicio({ salva, continuar, iniciar }: {
  salva: PartidaSalva | null;
  continuar: (p: PartidaSalva) => void;
  iniciar: (jogadores: number, imperio: boolean) => void;
}) {
  // Relê ao voltar da mesa: a partida em andamento pode ser outra.
  const atual = lerPartida() ?? salva;
  return (
    <main className="inicio" style={{ backgroundImage: `url(${capa})` }}>
      <div className="inicio-painel">
        <h1>Mecha <span>Wars</span></h1>
        <p>Forme seu exército, conquiste territórios e chegue a 8 estrelas antes dos seus inimigos.</p>
        {atual && (
          <button className="principal" onClick={() => continuar(atual)}>
            Continuar partida {nomeDoModo(atual)}
          </button>
        )}
        <h2>Uns contra os outros</h2>
        <div className="linha-botoes">
          {[2, 3, 4].map((n) => (
            <button key={n} onClick={() => iniciar(n, false)}>{n} jogadores</button>
          ))}
        </div>
        <h2>Contra o Império</h2>
        <div className="linha-botoes">
          {[1, 2, 3, 4].map((n) => (
            <button key={n} onClick={() => iniciar(n, true)}>{n === 1 ? 'Solo' : `${n} aliados`}</button>
          ))}
        </div>
        {atual && <p className="nota">Começar outra apaga a partida salva.</p>}
        <p className="nota">Todos jogam neste aparelho. O jogo controla o Império.</p>
      </div>
    </main>
  );
}

const nomeDoModo = ({ jogadores, imperio }: PartidaSalva): string =>
  !imperio ? `de ${jogadores} jogadores` : jogadores === 1 ? 'solo' : `de ${jogadores} aliados`;

function PartidaLocal({ partida, novaPartida }: {
  partida: PartidaSalva;
  novaPartida: () => void;
}) {
  const Cliente = useMemo(
    () => Client<Estado, BoardProps<Estado> & PropsMesa>({
      game: criarJogo(partida.imperio),
      board: Mesa,
      numPlayers: partida.jogadores,
      multiplayer: Local({ persist: temArmazenamento(), storageKey: chaveDaPartida(partida.id) }),
      debug: false,
      loading: () => <p className="carregando">Preparando a mesa…</p>,
    }),
    [partida],
  );
  // Um cliente fixo por jogador; só a mesa de quem deve agir aparece. Não troque o playerID de um
  // único cliente: o Local() mantém o assento antigo inscrito e mistura as visões dos dois.
  return Array.from({ length: partida.jogadores }, (_, i) => (
    <Cliente key={i} matchID={partida.id} playerID={String(i)} novaPartida={novaPartida} />
  ));
}
