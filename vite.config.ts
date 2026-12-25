import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Caminhos relativos: o site funciona em usuario.github.io/<qualquer-repositorio>/.
  base: './',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    // O boardgame.io usa importação de diretórios, que o Node não resolve em ESM.
    server: { deps: { inline: [/boardgame\.io/] } },
  },
});
