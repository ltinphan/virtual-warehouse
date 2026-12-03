import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base so the built site also works from a sub-path (GitHub Pages).
  base: './',
  plugins: [react()],
  build: {
    // Rolldown-native chunking (Vite 8): split the heavy deps into their own
    // chunks so the app code chunk stays small and vendor chunks cache
    // across deploys.
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: 'vendor-three', test: /node_modules\/(three|three-stdlib)/ },
            { name: 'vendor-r3f', test: /node_modules\/@react-three/ },
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler)/ },
          ],
        },
      },
    },
  },
});
