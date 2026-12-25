# Decisões provisórias

O manual v1.0 é omisso ou ambíguo nos pontos abaixo. O protótipo adota uma leitura de cada um para poder
funcionar. Todas podem mudar.

| Ponto | O que o manual diz | O que o protótipo faz | Onde mudar |
| --- | --- | --- | --- |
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
| Momento das Conquistas | "Ao atender os requisitos" | Verifica sozinho no início do turno, após compras e após combates; não espera o jogador pedir | `verificarConquistas` |
| Conquista comum cumprida | Não diz se é reposta | Não é reposta | `entregarConquistas` |
| Dois jogadores cumprem juntos | Não diz | Prioridade do jogador da vez, depois sentido horário | `entregarConquistas` |
| Conquistas de cor ausente | Só manda remover as 3+ e 4+ | Remove também as cores fora da partida, que seriam impossíveis | `src/dados/conquistas.ts` |
| Conquistas 1 a 5 e 15 ("conquistar") | Não diz se vale território já perdido | É preciso ter os territórios ao mesmo tempo | `src/regras/conquistas.ts` |
| Conquistas 9 e 10 ("onde haja") | Não diz de que lado | Vale nível 10 de qualquer lado, desde o início do combate | `src/regras/conquistas.ts` |
| Quem controla a defesa de território independente | Não diz se acumula feitos | Não acumula: só contam combates com unidades próprias | `feitosDoCombate` |
| Recursos por estrela | "Nos seus territórios" | Estrelas de Conquistas não geram Recursos | `src/regras/vitoria.ts` |
| Quantas Melhorias por Mecha | Não diz | Sem limite; Blindagens somam | `resistencia` |
| Melhoria em Mecha recém-comprado | "Um Mecha do comprador" | A regra aceita; na tela, só dá para escolher Mechas que já estão na Base | `comprarNoMercado` |
| Blindagem e Piloto | "Suporta nível +4" | O Mecha cai com Dano igual a nível + Blindagem; o Piloto cai junto com o dobro disso | `aplicarDano` |
| Dano acima do nível, com Blindagem | Não diz | O Mecha vale zero na força, sem descontar do Piloto | `forcaUnidade` |
| Armamento pesado | "O mecha pode utilizar qualquer valor" | Libera o lado atacante inteiro, enquanto o Mecha estiver de pé | `limiteFogo` |
| Feixe de P.E.M. | Não diz de que lado | Só anula inimigos, e só enquanto o Mecha com o Feixe estiver de pé | `anulada` |
| Cadência aprimorada | "Em sequência" | Encerrar a sequência passa a vez, mas não conta como passe | `disparar` |
| Alcance aprimorado | "Antes de iniciar o combate" | 1 carta por cópia; depois vale a ordem normal do Comandante | `iniciarCombate` |
| Corpo a corpo | "Recupere 1 carta que tenha jogado" | Vale para carta no descarte ou anexada a um inimigo; nesse caso, o Dano sai com ela | `recuperaveis` |
| Deck de Missões esgotado | Não diz | As fracassadas são reembaralhadas; as cumpridas ficam com quem venceu | `novaMissao` |
| Limite de Mechas na Missão | Só no ataque a território e na referência rápida | Também vale: Mechas enviados até o número de Poder de Fogo na mão | `investirEmMissao` |
| Interceptação | "1 Poder de Fogo por mecha" | Limita só quem investe, pelo número de Mechas enviados; conta também cartas gastas em habilidades | `cartasRestantes` |
| Estrelas de Missão | "Para a contagem de Estrelas" | Contam para a vitória, mas não geram Recursos | `src/regras/vitoria.ts` |
| Quem recebe Ranking | "Um piloto do time vencedor" | Qualquer Piloto sobrevivente do combate, mesmo exposto; a carta é vista antes da escolha. Quem só controlou a defesa não recebe | `prepararPromocao` |
| Quantos Rankings por Piloto | Não diz | Sem limite; cópias somam | `habilidade` |
| Piloto sem Mecha | Vale zero | Também não usa habilidades | `habilidade` |
| "Nível +2" e "+4" | Não diz o alcance | Contam na força e na escolha do Comandante; as Conquistas usam o nível impresso | `nivelDoPiloto` |
| Manobras evasivas | "Descarte imediatamente" | Automático, e antes de Interceptar | `mirar` |
| Liderança | "Escolha sempre os alvos" | Vale para cartas disparadas; não muda o alvo das habilidades que descartam cartas | `disparar` |
| Ataque coordenado, Morte vinda do céu e Ataque mortal | Não diz quando | Ocupam a vez, no lugar de um disparo; ignoram o limite de nível e o Escudo; o Piloto do Mecha destruído fica exposto | `usarEspecial` |
| Mecha do Ataque mortal | "Pertencerá ao jogador que vencer" | Mantém Danos e Melhorias; se a defesa de um território ou Missão vencer, vai ao descarte | `encerrarCombate` |
| Conquista 18 | "Utilizar 30 ou mais níveis" | Conta só cartas disparadas, não as gastas em habilidades | `disparar` |
| Pontos de Vitória | Não define | Pontos = estrelas | `src/regras/vitoria.ts` |
| Desempate | Não define | Mais territórios; persistindo, empate | `src/regras/vitoria.ts` |

## Decidido por Estevam em 25/12/2026

- **Missões:** o Acervo é a pilha de Missões, com uma única carta revelada. Ela só sai quando alguém investe, vencendo ou
  perdendo, e então a próxima é revelada. A defesa é sacada do topo dos decks na hora e descartada depois; nenhuma carta
  fica reservada. Substitui a regra do manual v1.0 de preparar um Acervo e revelar 1 carta por turno.

## Divergências entre as cartas e o manual

- O ícone de munição está em 3 Mechas e em nenhum Piloto; o de canhão, em 5 Pilotos e em nenhum Mecha. **Decidido por
  Estevam em 25/12/2026:** são a mesma arma e dão o bônus. Falta igualar o desenho nas cartas.
- **Equilíbrio:** Titan, Aegis e Echo Runner somam 21 pontos e têm os 8 ícones de arma. Dá para cumprir a Conquista 13 já
  na seleção inicial, se os três estiverem no mercado.
- A arte do piloto Rhys Calder traz "IRHYS CALDER".

## Divergências da planilha `Cartas.xlsx` (recebida em 25/12/2026)

| Ponto | Planilha | O que o protótipo faz |
| --- | --- | --- |
| Táticas ofensivas e defensivas | +3 na aba Cartas, +4 na aba Ranking | +4, como na arte e no manual |
| Blindagem nível 2 | +6 na aba Cartas, +8 na aba Melhorias | +8, como no manual |
| Conquistas 9 e 10 | "Contra um jogador que possua" nível 10 | Segue a carta impressa: "onde haja", de qualquer lado |
| Escolta | "Número máximo de mechas: 2" | 2 ou menos; o ícone "<2" da carta sugere só 1 |
| Aba "Últimas alterações de regras" | Espólios, ataque sincronizado, produção pelo mercado, Piloto morre com o Mecha, setup de 6 cartas | Não adota: contradizem o manual. Aguarda decisão de Estevam |

A aba "Mechas vs Ícones" confere com as armas dos 10 Mechas em `src/dados/cartas.ts`.

## Ainda fora do protótipo

O Império (modos solo e cooperativo), que depende de decisões de regra:

- **Modo solo:** quem controla a defesa, se não há jogador à esquerda? Quantos territórios entram em jogo?
- **Império na defesa:** usa Poder de Fogo? Quantas cartas?
