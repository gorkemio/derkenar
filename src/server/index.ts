import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { AppDatabase } from './db.js';
import { EvrenClient } from './evrenClient.js';
import { isLoopbackHost } from './security.js';

const config = loadConfig();
const db = new AppDatabase(config.dataDir);
const evren = new EvrenClient(config.evrenApiKey, config.evrenBaseUrl);
const app = createApp({ db, evren, allowedHosts: config.allowedHosts });

serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  },
  (info) => {
    const shownHost = config.host.includes(':') ? `[${config.host}]` : config.host;
    console.log(
      `[Derkenar] API sunucusu hazır: http://${shownHost}:${info.port} (EVREN_API_KEY: ${evren.isConfigured ? 'tanımlı' : 'eksik'})`,
    );
    if (!isLoopbackHost(config.host)) {
      console.warn(
        '[Derkenar] Uyarı: sunucu yerel ağa açık ve kimlik doğrulaması yok. Ağdaki herkes notlarını okuyabilir ve API kotanı kullanabilir.' +
          (config.allowedHosts.length ? '' : ' Bu makinenin ağ adresini ALLOWED_HOSTS içine yazmazsan istekler reddedilir.'),
      );
    }
  },
);
