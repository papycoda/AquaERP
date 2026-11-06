import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function resolveApiProxyTarget(rawApiBase?: string): string {
  if (!rawApiBase) {
    return 'http://127.0.0.1:8000';
  }

  try {
    return new URL(rawApiBase).origin;
  } catch {
    return 'http://127.0.0.1:8000';
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = resolveApiProxyTarget(env.VITE_API_BASE_URL);
  const allowedHosts = [
    'localhost',
    '127.0.0.1',
    '.ngrok-free.dev',
    'tama-parallelepipedic-patchouly.ngrok-free.dev'
  ];

  return {
    plugins: [
      react()
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            validation: ['zod']
          }
        }
      }
    },
    server: {
      port: 3000,
      allowedHosts,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true
        }
      }
    }
  };
});
