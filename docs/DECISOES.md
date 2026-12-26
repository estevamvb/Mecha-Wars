# Decisões de regra

O protótipo segue o manual 2.0, que traz as decisões de Estevam de 25 e 26/12/2026. As duas primeiras tabelas são
leituras ainda **provisórias**; a terceira lista o que foi **confirmado**.

## Provisório: Império, solo e cooperativo

| Ponto | O que o manual diz | O que o protótipo faz | Onde mudar |
| --- | --- | --- | --- |
| Territórios no cooperativo | Não diz | O Império conta como uma Facção: 3 cores com 2 jogadores, 4 com 3 ou 4 | `criarJogo` |
| Conquistas no solo e no cooperativo | "Jogadores + 1" | Conta o Império: 3 reveladas no solo | `criarJogo` |
| Defesa automática | "Saque o Poder de Fogo da defesa e some" | O jogo atira pela defesa, com os alvos do Império e a maior carta permitida | `agirSozinho` |
| Empates do Império | "Os jogadores escolhem"; o script também diz "aleatório" | Sorteio | `src/regras/imperio.ts` |
| Limite de nível no ataque do Império | Não diz | Vale também para ele; cartas acima do seu maior Mecha ficam sem uso | `limiteFogo` |
| Território protegido ou nenhum território | Não diz | Procura outro alvo; sem alvo, recruta | `alvoDoImperio` |
| Território entregue ao Império | "+1 estrela por combate vencido" | Dá o território, mas não a Vitória de Combate | `entregarTerritorio` |
| Missão fracassada contra defesa neutra | Não diz | Não dá Vitória de Combate ao Império | `encerrarCombate` |
| Ranking e Conquista secreta do Império | Não diz | Não recebe | `prepararPromocao` |
| Pilotos e Mechas do Império sem par | Não diz | São reunidos na Preparação dele | `prepararImperio` |
| Regra de 2 jogadores no solo | "Mechas não ficam Destacados" | Vale para o jogador, não para o Império | `devolverAtacantes` |
| Ataque entre aliados | Não diz | Não é permitido | `reconhecer` |
| 8 estrelas contra o Império | "Antes do Império" | Vence quem chegar primeiro; as prateadas só pesam se os territórios acabarem | `verificarVitoria` |

## Provisório: demais pontos

| Ponto | O que o manual diz | O que o protótipo faz | Onde mudar |
| --- | --- | --- | --- |
| Dano acima do nível, com Blindagem | Não diz | O Mecha vale zero na força, sem descontar do Piloto | `forcaUnidade` |
| Deck de Missões esgotado | Não diz | As fracassadas são reembaralhadas; as cumpridas ficam com quem venceu | `novaMissao` |
| Interceptação | "1 Poder de Fogo por mecha" | Limita só quem investe, pelo número de Mechas enviados; conta também cartas gastas em habilidades | `cartasRestantes` |
| Estrelas de Missão | "Para a contagem de Estrelas" | Contam para a vitória, mas não geram Recursos | `src/regras/vitoria.ts` |
| Quantos Rankings por Piloto | Não diz | Sem limite; cópias somam | `habilidade` |
| Piloto sem Mecha | Vale zero | Também não usa habilidades | `habilidade` |
| "Nível +2" e "+4" | Não diz o alcance | Contam na força e na escolha do Comandante; as Conquistas usam o nível impresso | `nivelDoPiloto` |
| Manobras evasivas | "Descarte imediatamente" | Automático, e antes de Interceptar | `mirar` |
| Liderança | "Escolha sempre os alvos" | Vale para cartas disparadas; não muda o alvo das habilidades que descartam cartas | `disparar` |
| Ataque coordenado, Morte vinda do céu e Ataque mortal | Não diz quando | Ocupam a vez, no lugar de um disparo; ignoram o limite de nível e o Escudo; o Piloto do Mecha destruído fica exposto | `usarEspecial` |
| Mecha do Ataque mortal | "Pertencerá ao jogador que vencer" | Mantém Danos e Melhorias; se a defesa de um território ou Missão vencer, vai ao descarte | `encerrarCombate` |
| Conquista 18 | "Utilizar 30 ou mais níveis" | Conta só cartas disparadas, não as gastas em habilidades | `disparar` |

## Confirmado por Estevam (25 e 26/12/2026)

| Regra | Onde está |
| --- | --- |
| Especialidade: +2 | `src/regras/config.ts` |
| O combate termina com dois passes seguidos; quem passou volta a jogar se o outro atirar | `passar` |
| O atacante usa Poder de Fogo até o Nível impresso do seu maior Mecha ainda de pé | `limiteFogo` |
| Mechas no ataque até o número de Poder de Fogo na mão, contra qualquer alvo | `atacar` |
| Recuar após o Reconhecimento perde a ação; o defensor pode jogar 1 Poder de Fogo de graça. Em território independente e contra o Império, a carta sai do topo do deck (leitura do protótipo) | `recuar`, `revidar` |
| Unidades Destacadas não trocam Piloto nem Mecha | `anexarPiloto` |
| Territórios não recebem Dano | `disparar` |
| O mercado tem 4 Melhorias; dá para comprar várias, até para um Mecha da mesma compra; sem limite por Mecha | `comprarNoMercado` |
| O Mecha cai com Dano de Nível + Blindagem; o Piloto cai junto se o Dano chegar ao dobro do Nível, sem a Blindagem | `aplicarDano` |
| Armamento pesado vale para todo o lado atacante; P.E.M., só contra inimigos e com o Mecha de pé | `limiteFogo`, `anulada` |
| Encerrar a Cadência não conta como passe; Alcance dá 1 carta por cópia antes do combate | `disparar`, `iniciarCombate` |
| Corpo a corpo: 1 vez por combate, ao eliminar um Mecha, recupera na hora 1 carta de até 5 jogada nele | `recuperar` |
| Ranking: o vencedor saca 2, dá 1 a um Piloto que participou e devolve a outra ao topo; vale para Missões | `promover` |
| Cada 10 estrelas prateadas (cartas de Mecha, Piloto, Recurso e Poder de Fogo) valem 1 dourada na contagem final | `placar` |
| Desempate: mais territórios; persistindo, empate | `verificarVitoria` |
| Conquistas: verificadas após cada resolução, sem reposição; prioridade do jogador da vez; territórios ao mesmo tempo; nível 10 de qualquer lado; saem as de cor ausente | `src/regras/conquistas.ts` |
| Só estrelas de territórios geram Recursos | `estrelasDosTerritorios` |
| Territórios roxos só com 5 jogadores (miniexpansão, fora do protótipo) | `src/dados/cartas.ts` |
| Solo: territórios de 2 jogadores; o próprio jogador fica com a defesa neutra | `criarJogo` |
| O Império defende com 1 Poder de Fogo do deck por Mecha atacante | `atacar` |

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
| Escolta | "Número máximo de mechas: 2" | 2 ou menos; o ícone "<2" da carta sugere só 1 |
| Aba "Últimas alterações de regras" | Espólios, ataque sincronizado, produção pelo mercado, Piloto morre com o Mecha, setup de 6 cartas | Não adota: Estevam decidiu deixá-las de fora |

A aba "Mechas vs Ícones" confere com as armas dos 10 Mechas em `src/dados/cartas.ts`.

## Equilíbrio contra o Império

Com jogadores simulados por um robô simples, o Império venceu quase todas as partidas (58 de 60, com 1, 2 e 4
jogadores). O robô não planeja nem coopera, então isso não mede a dificuldade real, mas indica o que observar nos testes
com pessoas: o Império nunca gasta cartas, só cresce, e cada território conquistado cedo vira alvo dele.
