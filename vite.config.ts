import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base so the built site also works from a sub-path (GitHub Pages).
  base: './',
  plugins: [react()],
});
