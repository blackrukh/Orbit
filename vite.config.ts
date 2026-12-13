import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// es2020 is supported by Orbit's intended Windows WebView2 and macOS WebKit baselines.
// Avoid process.env here because the frontend tsconfig does not load Node ambient types.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: { target: 'es2020' },
});
