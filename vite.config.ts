import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;
const gameIds = readdirSync(resolve(root, 'games'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

export default defineConfig({
  // GitHub Pages serves the site from https://kavispires.github.io/replayground/.
  base: process.env.GITHUB_PAGES ? '/replayground/' : '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': resolve(root, 'shared'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        hub: resolve(root, 'index.html'),
        ...Object.fromEntries(gameIds.map((id) => [id, resolve(root, 'games', id, 'index.html')])),
      },
    },
  },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'hub',
          include: ['src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['src/test-setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'shared',
          include: ['shared/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['shared/test-setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'cast-toons',
          include: ['games/cast-toons/src/**/*.test.{ts,tsx}'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'agent-boulevard',
          include: ['games/agent-boulevard/src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['games/agent-boulevard/src/test/setup.ts'],
        },
      },
      {
        extends: true,
        test: { name: 'got-five', include: ['games/got-five/src/**/*.test.{ts,tsx}'], environment: 'node' },
      },
      {
        extends: true,
        test: { name: 'race', include: ['games/race/src/**/*.test.{ts,tsx}'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'logic-vault',
          include: ['games/logic-vault/src/**/*.test.{ts,tsx}'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: { name: 'pop-rush', include: ['games/pop-rush/src/**/*.test.{ts,tsx}'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'hotline-pizza',
          include: ['games/hotline-pizza/src/**/*.test.{ts,tsx}'],
          environment: 'node',
        },
      },
    ],
  },
});
