# Decisões provisórias

O manual v1.0 é omisso ou ambíguo nos pontos abaixo. O protótipo adota uma leitura de cada um para poder
funcionar. Todas podem mudar.

| Ponto | O que o manual diz | O que o protótipo faz | Onde mudar |
| --- | --- | --- | --- |
| Lista de cartas | Não traz | 40 Mechas, 40 Pilotos, 40 de Poder de Fogo e 40 Recursos, níveis 1 a 10; territórios de nível 3, 5 e 7, com 1, 2 e 3 estrelas | `src/dados/cartas.ts` |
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

## Ainda fora do protótipo

Missões, Melhorias, Ranking, Conquistas e o Império. As Missões e o modo solo dependem de decisões de regra:

- **Acervo da Missão:** o preparo embaralha as cartas, mas o combate pede os Pilotos já anexados. Quem fica com quem?
- **Modo solo:** quem controla a defesa, se não há jogador à esquerda? Quantos territórios entram em jogo?
- **Império na defesa:** usa Poder de Fogo? Quantas cartas?
- **Escolta:** o ícone "<2" deve ser "2 ou menos"?
