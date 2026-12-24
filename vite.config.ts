import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { createFoundryEmulatorApp } from './server/app';
import { ONTOLOGY_RID } from './server/ontologyStore';

function foundryEmulatorPlugin(): Plugin {
  return {
    name: 'foundry-ontology-v2-emulator',
    configureServer(server) {
      if (process.env.VITEST) return;
      const { app, store, stop } = createFoundryEmulatorApp();
      console.log(
        `[Palantir Foundry Emulator] Mounted on Vite dev server — Ontology ${ONTOLOGY_RID} (${store.aircraft.length} BETA MV250 UAVs)`
      );
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) {
          app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1], next);
          return;
        }
        next();
      });
      server.httpServer?.once('close', stop);
    },
  };
}

export default defineConfig({
  plugins: [react(), foundryEmulatorPlugin()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@osdk-local': path.resolve(__dirname, 'src/osdk'),
    },
  },
  server: {
    port: 5173,
  },
  build: {
    target: 'esnext',
  },
});
