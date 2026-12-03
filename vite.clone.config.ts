import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    lib: { entry: 'src/clone-ground.ts', formats: ['es'], fileName: () => 'our-ground.js' },
    outDir: 'valley-clone/js/infinite', emptyOutDir: false, minify: false,
    rollupOptions: { external: ['three'] },
  },
});
