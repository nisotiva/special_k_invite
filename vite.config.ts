import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative paths support GitHub Pages hosting under the repository name.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', cinema: 'cinema.html' } } },
});
