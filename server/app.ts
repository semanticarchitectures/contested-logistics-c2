import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import {
  FoundryOntologyStore,
  ONTOLOGY_RID,
  type OntologyObjectTypeName,
} from './ontologyStore';
import { TheaterSimulationEngine } from './simulationEngine';

const VALID_OBJECT_TYPES = new Set<OntologyObjectTypeName>([
  'Mv250Aircraft',
  'Airfield',
  'TransportMission',
  'FlightPlan',
  'C2Message',
  'WeatherHazard',
  'CargoDemand',
]);

export function createFoundryEmulatorApp(): {
  app: Express;
  store: FoundryOntologyStore;
  stop: () => void;
} {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const store = new FoundryOntologyStore();
  const simEngine = new TheaterSimulationEngine(store);
  const sseClients = new Set<Response>();

  function broadcastSnapshot(): void {
    if (sseClients.size === 0) return;
    const payload = `data: ${JSON.stringify(store.getSnapshot())}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  }

  const timer = setInterval(() => {
    if (store.simulation.running) {
      simEngine.step(1);
      broadcastSnapshot();
    }
  }, 1000);
  timer.unref?.();

  // ==================== PALANTIR FOUNDRY ONTOLOGY V2 API EMULATOR ====================

  app.get('/api/v2/ontologies/:ontologyRid/fullMetadata', (_req: Request, res: Response) => {
    const schemaPath = path.resolve(process.cwd(), 'foundry/ontology/ontology.json');
    try {
      const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
      res.json(schema);
    } catch (err) {
      res.status(500).json({ errorCode: 'SCHEMA_LOAD_ERROR', message: String(err) });
    }
  });

  app.get('/api/v2/ontologies/:ontologyRid/objects/:objectType', (req: Request, res: Response) => {
    const objectType = String(req.params.objectType) as OntologyObjectTypeName;
    if (!VALID_OBJECT_TYPES.has(objectType)) {
      res.status(404).json({
        errorCode: 'OBJECT_TYPE_NOT_FOUND',
        message: `Unknown ObjectType "${objectType}" in ontology ${req.params.ontologyRid}`,
      });
      return;
    }

    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 200;
    let where: Record<string, unknown> | undefined;
    let orderBy: Record<string, 'asc' | 'desc'> | undefined;

    if (typeof req.query.where === 'string') {
      try {
        where = JSON.parse(req.query.where);
      } catch {
        res.status(400).json({ errorCode: 'INVALID_WHERE', message: 'Invalid JSON in where parameter' });
        return;
      }
    }
    if (typeof req.query.orderBy === 'string') {
      try {
        orderBy = JSON.parse(req.query.orderBy);
      } catch {
        const [field, dir] = req.query.orderBy.replace(/^p\./, '').split(':');
        if (field) orderBy = { [field]: dir === 'desc' ? 'desc' : 'asc' };
      }
    }

    res.json(store.fetchObjects(objectType, { pageSize, where, orderBy }));
  });

  app.get(
    '/api/v2/ontologies/:ontologyRid/objects/:objectType/:primaryKey',
    (req: Request, res: Response) => {
      const objectType = String(req.params.objectType) as OntologyObjectTypeName;
      if (!VALID_OBJECT_TYPES.has(objectType)) {
        res.status(404).json({ errorCode: 'OBJECT_TYPE_NOT_FOUND' });
        return;
      }
      const obj = store.getObject(objectType, String(req.params.primaryKey));
      if (!obj) {
        res.status(404).json({ errorCode: 'OBJECT_NOT_FOUND' });
        return;
      }
      res.json(obj);
    }
  );

  app.post(
    '/api/v2/ontologies/:ontologyRid/actions/:actionType/apply',
    (req: Request, res: Response) => {
      const actionType = String(req.params.actionType);
      const parameters = (req.body?.parameters ?? req.body ?? {}) as Record<string, unknown>;
      try {
        const outcome = store.applyAction(actionType, parameters);
        broadcastSnapshot();
        res.json(outcome);
      } catch (err) {
        res.status(400).json({
          errorCode: 'ACTION_VALIDATION_FAILED',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  );

  // ==================== THEATER SNAPSHOT, STREAM & SIM CONTROL ====================

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      ontologyRid: ONTOLOGY_RID,
      aircraftCount: store.aircraft.length,
      airfieldCount: store.airfields.length,
      missionCount: store.missions.length,
    });
  });

  app.get('/api/theater/snapshot', (_req: Request, res: Response) => {
    res.json(store.getSnapshot());
  });

  app.get('/api/theater/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify(store.getSnapshot())}\n\n`);
    sseClients.add(res);

    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.post('/api/theater/simulation', (req: Request, res: Response) => {
    const { running, speedMultiplier, reset } = req.body ?? {};
    if (reset === true) {
      store.reset();
    }
    if (typeof running === 'boolean') {
      store.simulation.running = running;
    }
    if (typeof speedMultiplier === 'number' && speedMultiplier >= 1 && speedMultiplier <= 120) {
      store.simulation.speedMultiplier = speedMultiplier;
    }
    broadcastSnapshot();
    res.json(store.simulation);
  });

  return {
    app,
    store,
    stop: () => clearInterval(timer),
  };
}
