import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createFoundryEmulatorApp } from './app';
import { ONTOLOGY_RID } from './ontologyStore';

const PORT = Number(process.env.PORT ?? 4100);
const { app, store } = createFoundryEmulatorApp();

// Serve built production frontend if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(
    `[Palantir Foundry Emulator] Ontology ${ONTOLOGY_RID} live on http://127.0.0.1:${PORT} (${store.aircraft.length} BETA MV250 UAVs)`
  );
});
