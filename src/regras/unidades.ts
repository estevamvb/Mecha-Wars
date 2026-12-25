import { PROVISORIO } from './config';
import type { Arma, EfeitoMelhoria, EfeitoRanking, Fogo, Jogador, Lado, Mecha, Melhoria, Piloto, Unidade } from './tipos';

export const soma = (cartas: { nivel: number }[]): number =>
  cartas.reduce((total, carta) => total + carta.nivel, 0);

export const unidadeDeMecha = (mecha: Mecha): Unidade => ({
  id: `u-${mecha.id}`, mecha, piloto: null, danos: [], melhorias: [], destacada: false, exposto: false,
});

export const unidadeDePiloto = (piloto: Piloto): Unidade => ({
  id: `u-${piloto.id}`, mecha: null, piloto, danos: [], melhorias: [], destacada: false, exposto: false,
});

// O id segue o Mecha ou, sem ele, o Piloto; assim continua único se a carta destruída voltar ao jogo.

/** Mecha com Piloto anexado. */
export const ehUnidadeDeCombate = (u: Unidade): boolean => u.mecha !== null && u.piloto !== null;

export const prontas = (jogador: Jogador): Unidade[] =>
  jogador.base.filter((u) => ehUnidadeDeCombate(u) && !u.destacada);

/** Canhão (nos Pilotos) e munição (nos Mechas) são dois desenhos da mesma arma. */
const tipoDeArma = (arma: Arma): Arma => (arma === 'canhao' ? 'municao' : arma);
export const mesmaArma = (a: Arma, b: Arma): boolean => tipoDeArma(a) === tipoDeArma(b);

export const bonusEspecialidade = (u: Unidade): number =>
  u.mecha && u.piloto && u.mecha.armas.some((a) => mesmaArma(a, u.piloto!.especialidade))
    ? PROVISORIO.bonusEspecialidade
    : 0;

/** Quantas cópias de uma Melhoria o Mecha tem. */
export const tem = (u: Unidade, efeito: EfeitoMelhoria): number =>
  u.mecha ? u.melhorias.filter((m) => m.efeito === efeito).length : 0;

/** Quantas cópias de um Ranking estão ativas. Sem Mecha, o Piloto não usa habilidades. */
export const habilidade = (u: Unidade, efeito: EfeitoRanking): number =>
  u.mecha && u.piloto ? u.piloto.ranking.filter((r) => r.efeito === efeito).length : 0;

/** Nível do Piloto com o Ranking. As Táticas só contam no lado certo do combate. */
export const nivelDoPiloto = (u: Unidade, lado?: Lado): number =>
  (u.piloto?.nivel ?? 0) + 2 * habilidade(u, 'experiencia') +
  4 * (lado === 'ataque' ? habilidade(u, 'ofensiva') : lado === 'defesa' ? habilidade(u, 'defensiva') : 0);

/** Dano que destrói o Mecha: o Nível mais as Blindagens. */
export const resistencia = (u: Unidade): number =>
  (u.mecha?.nivel ?? 0) + 4 * tem(u, 'blindagem4') + 8 * tem(u, 'blindagem8');

/** O Escudo defletor barra cartas de valor 5 ou menor. */
export const podeReceber = (u: Unidade, carta: Fogo): boolean => carta.nivel > 5 || tem(u, 'escudo') === 0;

/**
 * Mecha + Piloto − Dano + Bônus. Piloto sem Mecha vale zero. Com Blindagem o Dano pode
 * passar do Nível; o Mecha então vale zero, sem descontar do Piloto.
 */
export const forcaUnidade = (u: Unidade, lado?: Lado): number =>
  u.mecha && u.piloto
    ? Math.max(0, u.mecha.nivel - soma(u.danos)) + nivelDoPiloto(u, lado) + bonusEspecialidade(u)
    : 0;

export type ErroAnexar = 'inexistente' | 'mesma' | 'sem-piloto' | 'sem-mecha' | 'piloto-exposto';

/** Move o Piloto de `origem` para o Mecha de `destino`; se já houver Piloto, troca. */
export function anexarPiloto(jogador: Jogador, origemId: string, destinoId: string): ErroAnexar | null {
  const origem = jogador.base.find((u) => u.id === origemId);
  const destino = jogador.base.find((u) => u.id === destinoId);
  if (!origem || !destino) return 'inexistente';
  if (origem === destino) return 'mesma';
  if (!origem.piloto) return 'sem-piloto';
  if (!destino.mecha) return 'sem-mecha';
  if (origem.exposto) return 'piloto-exposto';

  const anterior = destino.piloto;
  destino.piloto = origem.piloto;
  origem.piloto = anterior;
  // Trocar de Mecha não recupera quem já lutou: a posição Destacada acompanha a troca.
  const destacada = origem.destacada || destino.destacada;
  destino.destacada = destacada;
  if (anterior) origem.destacada = destacada;

  if (!origem.mecha && !origem.piloto) {
    jogador.base = jogador.base.filter((u) => u !== origem);
  } else if (!origem.mecha && origem.piloto) {
    origem.id = `u-${origem.piloto.id}`;
  }
  return null;
}

export type Impacto = 'dano' | 'mecha-destruido' | 'mecha-e-piloto-destruidos' | 'piloto-eliminado';

export interface Destrocos {
  impacto: Impacto;
  mecha: Mecha | null;
  piloto: Piloto | null;
  fogo: Fogo[];
  melhorias: Melhoria[];
}

/**
 * Aplica uma carta de Poder de Fogo a um alvo e devolve o que vai ao descarte.
 * Dano >= resistência (Nível + Blindagens) destrói o Mecha; o dobro disso leva também o Piloto;
 * um Piloto exposto cai com qualquer carta.
 */
export function aplicarDano(alvo: Unidade, carta: Fogo): Destrocos {
  if (!alvo.mecha) {
    const piloto = alvo.piloto;
    alvo.piloto = null;
    return { impacto: 'piloto-eliminado', mecha: null, piloto, fogo: [carta], melhorias: [] };
  }
  alvo.danos.push(carta);
  const dano = soma(alvo.danos);
  const limite = resistencia(alvo);
  if (dano < limite) return { impacto: 'dano', mecha: null, piloto: null, fogo: [], melhorias: [] };

  // A Blindagem protege também o Piloto: o dobro é o da resistência total.
  return destruir(alvo, dano >= limite * 2);
}

/** Destrói o Mecha do alvo. Se o Piloto sobreviver, fica exposto. */
export function destruir(alvo: Unidade, levaPiloto = false): Destrocos {
  const { mecha, danos, melhorias } = alvo;
  const piloto = levaPiloto ? alvo.piloto : null;
  alvo.mecha = null;
  alvo.danos = [];
  alvo.melhorias = [];
  if (levaPiloto || !alvo.piloto) {
    alvo.piloto = null;
  } else {
    alvo.exposto = true;
    alvo.id = `u-${alvo.piloto.id}`;
  }
  return {
    impacto: levaPiloto ? 'mecha-e-piloto-destruidos' : 'mecha-destruido',
    mecha, piloto, fogo: danos, melhorias,
  };
}
