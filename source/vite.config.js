import { defineConfig } from 'vite';
// Le site publié est à la racine du dépôt (GitHub Pages, site utilisateur).
export default defineConfig({
  base: './',
  build: { outDir: '..', emptyOutDir: false, chunkSizeWarningLimit: 2000 },
});
