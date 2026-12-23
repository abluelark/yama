import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, '.', '');
  const subsonicUrl = env.VITE_SUBSONIC_URL;

  // Vitest also runs as 'serve', in 'test' mode, but its tests need no server.
  if (command === 'serve' && mode !== 'test' && !subsonicUrl) {
    throw new Error('VITE_SUBSONIC_URL is required for the /rest development proxy.');
  }

  return {
    plugins: [react(), tailwindcss()],
    server: subsonicUrl ? {
      proxy: {
        '/rest': {
          target: subsonicUrl,
          changeOrigin: true,
        },
      },
    } : undefined,
  };
});
