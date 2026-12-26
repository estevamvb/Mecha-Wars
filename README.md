# Mecha Wars: protótipo web

Versão web do jogo de cartas Mecha Wars, feita com TypeScript, Vite, React e boardgame.io.
Funciona como página estática: 1 a 4 jogadores usam o mesmo aparelho, uns contra os outros ou contra o Império,
e a partida fica salva no navegador.

Usa as cartas e as artes do Protótipo 1.0. Segue o manual 2.0; os pontos ainda provisórios estão em `docs/DECISOES.md`.

## Como rodar

Requer Node.js 22 ou mais recente.

```bash
npm install
npm run dev      # abre o jogo em modo de desenvolvimento
npm test         # testes das regras e simulações de partidas
npm run build    # gera a versão final em dist/
```

## Como publicar no GitHub Pages

1. Envie o projeto para o branch `main` de um repositório. No plano gratuito do GitHub, ele precisa ser público.
2. No repositório, abra **Settings > Pages** e escolha **GitHub Actions** em *Source*.
3. Cada envio para `main` testa, compila e publica o jogo.

## Organização

| Pasta | Conteúdo |
| --- | --- |
| `src/dados` | Nome, nível e ícones de cada carta. |
| `public/cartas` | Imagens das cartas em WebP. Trocar o arquivo troca a arte. |
| `ferramentas` | Script que gera as imagens leves a partir dos `.png` originais. |
| `src/regras` | Regras em TypeScript puro, sem React nem boardgame.io. |
| `src/jogo` | Fases, turnos e jogadas do boardgame.io, e o que cada jogador pode ver. |
| `src/ui` | Telas em React. |
| `tests` | Testes das regras, do turno e partidas completas entre robôs. |
| `docs/DECISOES.md` | Como o protótipo resolve os pontos em aberto do manual, e o que já foi confirmado. |

## Etapas

1. **Núcleo competitivo (pronto):** seleção inicial, 4 fases, mercado, investimentos, ataques, combate, reparos e vitória.
2. **Cartas reais (pronto):** Mechas, Pilotos, Poder de Fogo, Recursos, Territórios e versos.
3. **Conquistas (pronto):** comuns e secretas, verificadas automaticamente.
4. **Melhorias (pronto):** compra e os 8 efeitos.
5. **Ranking e Missões (pronto):** promoção de Pilotos, as 10 habilidades e as 10 Missões.
6. **O Império (pronto):** modos solo e cooperativo, e as decisões de regra do manual 2.0.
7. **Partidas online:** exigem servidor ou conexão direta entre navegadores.
