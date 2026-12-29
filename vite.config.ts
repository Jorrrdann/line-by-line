import { defineConfig } from 'vite';

// The built page goes in docs/, which GitHub Pages can serve with no build of its own.
export default defineConfig({ base: './', build: { outDir: 'docs', emptyOutDir: true, target: 'es2022' } });
