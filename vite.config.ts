import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely, so keep them in their own cached files
        manualChunks: {
          react: ['react', 'react-dom'],
          vendor: ['lucide-react', '@netlify/identity'],
        },
      },
    },
  },
});
