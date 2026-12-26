import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { criarFogo, criarMechas, criarPilotos, criarRecursos, criarTerritorios } from '../src/dados/cartas';
import { nivelComandante } from '../src/regras/combate';
import { comprar } from '../src/regras/pilhas';
import type { Jogador } from '../src/regras/tipos';
import { anexarPiloto, aplicarDano, bonusEspecialidade, forcaUnidade } from '../src/regras/unidades';
import { fogo, mecha, piloto, unidade } from './apoio';

const jogador = (...base: Jogador['base']): Jogador =>
  ({ id: '0', base, recursos: [], fogo: [], territorios: [], missoes: [], vitoriasDeCombate: 0, conquistas: [], secreta: null });

describe('força de combate', () => {
  it('soma Mecha e Piloto e subtrai o Dano', () => {
    expect(forcaUnidade(unidade(mecha(7), piloto(4), [fogo(3)]))).toBe(8);
  });
  it('soma o bônus quando a Especialidade coincide com a arma', () => {
    expect(forcaUnidade(unidade(mecha(7), piloto(4, 'p', true)))).toBe(13);
  });
  it('vale zero para Piloto sem Mecha', () => {
    expect(forcaUnidade(unidade(null, piloto(9)))).toBe(0);
  });
  it('ignora Pilotos sem Mecha ao definir o Comandante', () => {
    expect(nivelComandante([unidade(null, piloto(9)), unidade(mecha(2), piloto(3))])).toBe(3);
  });
});

describe('dano e destruição', () => {
  it('abaixo do Nível, a carta fica anexada', () => {
    const u = unidade(mecha(5), piloto(3));
    expect(aplicarDano(u, fogo(4)).impacto).toBe('dano');
    expect(u.danos).toHaveLength(1);
  });
  it('igual ao Nível destrói o Mecha e expõe o Piloto', () => {
    const u = unidade(mecha(5), piloto(3), [fogo(2)]);
    const d = aplicarDano(u, fogo(3));
    expect(d.impacto).toBe('mecha-destruido');
    expect(d.fogo).toHaveLength(2);
    expect(u).toMatchObject({ mecha: null, exposto: true, danos: [] });
  });
  it('igual ao dobro do Nível destrói também o Piloto', () => {
    const u = unidade(mecha(5), piloto(3));
    expect(aplicarDano(u, fogo(10)).impacto).toBe('mecha-e-piloto-destruidos');
    expect(u.piloto).toBeNull();
  });
  it('qualquer carta elimina um Piloto exposto', () => {
    const u = unidade(null, piloto(9));
    expect(aplicarDano(u, fogo(1)).impacto).toBe('piloto-eliminado');
  });
});

describe('anexar pilotos', () => {
  it('ocupa um Mecha vazio e libera o espaço do Piloto', () => {
    const j = jogador(unidade(mecha(5), null), unidade(null, piloto(3)));
    expect(anexarPiloto(j, 'u-p3', 'u-m5')).toBeNull();
    expect(j.base).toHaveLength(1);
    expect(j.base[0]!.piloto!.id).toBe('p3');
  });
  it('troca os Pilotos de dois Mechas', () => {
    const j = jogador(unidade(mecha(5), piloto(1)), unidade(mecha(6), piloto(2)));
    anexarPiloto(j, 'u-m5', 'u-m6');
    expect(j.base.map((u) => u.piloto!.id)).toEqual(['p2', 'p1']);
  });
  it('não troca Piloto nem Mecha de unidade Destacada', () => {
    const cansada = { ...unidade(mecha(5), piloto(1)), destacada: true };
    const j = jogador(cansada, unidade(mecha(6), piloto(2)));
    expect(anexarPiloto(j, 'u-m5', 'u-m6')).toBe('destacada');
    expect(anexarPiloto(j, 'u-m6', 'u-m5')).toBe('destacada');
    expect(j.base.map((u) => u.piloto!.id)).toEqual(['p1', 'p2']);
  });
  it('recusa um Piloto que acabou de perder o Mecha', () => {
    const j = jogador(unidade(mecha(5), null), { ...unidade(null, piloto(3)), exposto: true });
    expect(anexarPiloto(j, 'u-p3', 'u-m5')).toBe('piloto-exposto');
  });
});

describe('preparação', () => {
  it('reembaralha o descarte quando o deck acaba', () => {
    const pilha = { deck: [1], descarte: [2, 3] };
    expect(comprar(pilha, 2, (x) => x)).toEqual([1, 2]);
    expect(pilha).toEqual({ deck: [3], descarte: [] });
  });
  it.each([[2, 6], [3, 9], [4, 12]])('%i jogadores usam %i territórios', (n, total) => {
    const cartas = criarTerritorios(n, (x) => x);
    expect(cartas).toHaveLength(total);
    expect(new Set(cartas.map((t) => t.cor)).size).toBe(n);
  });
});

describe('baralho real', () => {
  const baralhos = {
    mechas: criarMechas(), pilotos: criarPilotos(), fogo: criarFogo(), recursos: criarRecursos(),
  };
  it.each(Object.entries(baralhos))('%s: 40 cartas, 4 por nível, ids únicos', (_, cartas) => {
    expect(new Set(cartas.map((c) => c.id)).size).toBe(40);
    for (let n = 1; n <= 10; n++) {
      expect(cartas.filter((c) => (c.tipo === 'recurso' ? c.valor : c.nivel) === n)).toHaveLength(4);
    }
  });
  it('toda carta em jogo tem sua imagem', () => {
    const cartas = [...Object.values(baralhos).flat(), ...criarTerritorios(4, (x) => x)];
    const faltando = cartas.filter((c) => !existsSync(`public/cartas/${c.imagem}.webp`));
    expect(faltando.map((c) => c.imagem)).toEqual([]);
  });
  it('todo Piloto combina com pelo menos 2 modelos de Mecha', () => {
    const modelos = baralhos.mechas.filter((m) => m.id.endsWith('a'));
    for (const p of baralhos.pilotos) {
      const pares = modelos.filter((m) => bonusEspecialidade(unidade(m, p)) > 0);
      expect(pares.length, p.nome).toBeGreaterThanOrEqual(2);
    }
  });
  it('o canhão dos Pilotos combina com a munição dos Mechas', () => {
    const xara = baralhos.pilotos.find((p) => p.nome === 'Xara Pulse')!;
    const pares = baralhos.mechas.filter((m) => bonusEspecialidade(unidade(m, xara)) > 0);
    expect([...new Set(pares.map((m) => m.nome))]).toEqual(['Vanguard', 'Thunderstrike', 'Aegis']);
  });
  it('os Mechas somam 8 tipos de ícone, como pede a Conquista 13', () => {
    expect(new Set(baralhos.mechas.flatMap((m) => m.armas)).size).toBe(8);
  });
});
