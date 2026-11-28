import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { AppDatabase } from './db.js';
import { EvrenClient } from './evrenClient.js';

const config = loadConfig();
const db = new AppDatabase(config.dataDir);
const evren = new EvrenClient(config.evrenApiKey, config.evrenBaseUrl);
const app = createApp({ db, evren });

serve(
  {
    fetch: app.fetch,
    port: config.port,
  },
  (info) => {
    console.log(
      `[Derkenar] API sunucusu hazır: http://localhost:${info.port} (EVREN_API_KEY: ${evren.isConfigured ? 'tanımlı' : 'eksik'})`,
    );
  },
);
