import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export interface Figura {
  imagem: string;
  descricao: string;
  /** Regra da carta, para as artes que só trazem ícones. */
  regra?: string;
}

/** As imagens ficam em public/, fora do código: trocar o arquivo troca a carta. */
export const urlCarta = (imagem: string) => `${import.meta.env.BASE_URL}cartas/${imagem}.webp`;
export const urlIcone = (arma: string) => `${import.meta.env.BASE_URL}icones/${arma}.png`;

const Contexto = createContext<(figuras: Figura[]) => void>(() => {});
export const useAmpliar = () => useContext(Contexto);

/** Janela que mostra uma ou mais cartas em tamanho de leitura. */
export function Ampliador({ children }: { children: ReactNode }) {
  const [figuras, setFiguras] = useState<Figura[]>([]);
  const janela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (figuras.length > 0) janela.current?.showModal();
  }, [figuras]);
  return (
    <Contexto value={setFiguras}>
      {children}
      <dialog ref={janela} className="ampliada" aria-label="Carta ampliada"
        onClose={() => setFiguras([])} onClick={() => janela.current?.close()}>
        <div>
          {figuras.map((f, i) => (
            <figure key={i}>
              <img src={urlCarta(f.imagem)} alt={f.descricao} />
              {f.regra && <figcaption>{f.regra}</figcaption>}
            </figure>
          ))}
        </div>
        <button>Fechar</button>
      </dialog>
    </Contexto>
  );
}

export function BotaoAmpliar({ figuras }: { figuras: Figura[] }) {
  const ampliar = useAmpliar();
  return (
    <button className="lupa" onClick={() => ampliar(figuras)}
      aria-label={`Ampliar ${figuras.map((f) => f.descricao).join(' e ')}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="2.5" d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" />
      </svg>
    </button>
  );
}
