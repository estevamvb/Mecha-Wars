# Decisões provisórias

O manual v1.0 é omisso ou ambíguo nos pontos abaixo. O protótipo adota uma leitura de cada um para poder
funcionar. Todas podem mudar.

| Ponto | O que o manual diz | O que o protótipo faz | Onde mudar |
| --- | --- | --- | --- |
| Ícone "canhão" | O bônus exige que o ícone do Piloto coincida com o do Mecha | Segue a arte: Xara Pulse, Corin Ashar, Selene Kaor, Yara Quillon e Valen Torque nunca recebem o bônus, pois nenhum Mecha tem o ícone deles | `src/dados/cartas.ts` |
| Territórios roxos | Prevê até 4 filas; o baralho tem 5 cores | Sorteia entre vermelho, amarelo, azul e verde; nenhuma Conquista cita o roxo | `src/dados/cartas.ts` |
| Nomes dos ícones de arma | Não traz | Descrevem o desenho: munição, labareda, explosão, impacto, meteoro, mísseis, metralhadora, lança, canhão | `src/ui/Cartas.tsx` |
| Bônus de Especialidade | Existe, sem valor | +2 | `src/regras/config.ts` |
| Mercado na seleção inicial | Não diz se é reposto | Repõe depois de cada jogador | `confirmarSelecao` |
| Passar no combate | "Até que não queiram ou não possam mais jogar" | Termina com dois passes seguidos; quem passou pode voltar a jogar se o outro atirar | `src/regras/config.ts` |
| Limite do atacante | "Nível do seu Mecha atacante de maior Nível" | Conta só os Mechas ainda de pé, pelo nível impresso, sem descontar o Dano | `limiteFogo` |
| Limite de Mechas por Poder de Fogo | Descrito no ataque a território independente; a referência rápida o cita como regra geral | Vale para os dois tipos de ataque | `atacar` |
| Reconhecimento | Não diz se é possível desistir | O jogador pode recuar, mas perde a ação | `recuar` |
| Reconhecimento contra Facção | Mostra o deck de Mechas, que não participa da defesa | Segue o texto do manual | `reconhecer` |
| Dano em territórios | Citado em Poder de Fogo e Reparos, ausente na seção Combate | Só unidades recebem Dano | `disparar` |
| Troca de Pilotos | Livre no Reagrupamento | Trocar não recupera unidade Destacada | `anexarPiloto` |
| Pontos de Vitória | Não define | Pontos = estrelas | `src/regras/vitoria.ts` |
| Desempate | Não define | Mais territórios; persistindo, empate | `src/regras/vitoria.ts` |

## Divergências entre as cartas e o manual

- O ícone de munição está em 3 Mechas (Vanguard, Thunderstrike e Aegis), mas em nenhum Piloto. O ícone de canhão está em
  5 Pilotos, mas em nenhum Mecha. Podem ser duas versões do mesmo ícone.
- As cartas de Ranking "Ataque mortal" e "Planejamento" não têm regra no manual.
- A arte do piloto Rhys Calder traz "IRHYS CALDER".

## Ainda fora do protótipo

Missões, Melhorias, Ranking, Conquistas e o Império. As Missões e o modo solo dependem de decisões de regra:

- **Acervo da Missão:** o preparo embaralha as cartas, mas o combate pede os Pilotos já anexados. Quem fica com quem?
- **Modo solo:** quem controla a defesa, se não há jogador à esquerda? Quantos territórios entram em jogo?
- **Império na defesa:** usa Poder de Fogo? Quantas cartas?
- **Escolta:** o ícone "<2" deve ser "2 ou menos"?
