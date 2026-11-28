import fs from 'node:fs';
import path from 'node:path';

export interface AppConfig {
  evrenApiKey: string;
  evrenBaseUrl: string;
  port: number;
  /** Dinlenecek arayüz. Varsayılan yalnızca bu bilgisayar (127.0.0.1). */
  host: string;
  /** HOST yerel ağa açıldığında Host/Origin başlığında kabul edilecek ek ana makine adları. */
  allowedHosts: string[];
  dataDir: string;
}

export function loadConfig(): AppConfig {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // Ignore malformed optional .env file during startup
    }
  }

  const rawKey = (process.env.EVREN_API_KEY ?? '').trim();
  const evrenApiKey = rawKey.includes('BURAYA_ANAHTARINIZI_YAZIN') ? '' : rawKey;
  const evrenBaseUrl = (
    process.env.EVREN_BASE_URL ?? 'https://evren-llmapi.ssyz.org.tr/v1'
  ).replace(/\/+$/, '');
  const port = Number.parseInt(process.env.PORT ?? '3001', 10) || 3001;
  const host = (process.env.HOST ?? '').trim() || '127.0.0.1';
  const allowedHosts = (process.env.ALLOWED_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR ?? './data');

  return {
    evrenApiKey,
    evrenBaseUrl,
    port,
    host,
    allowedHosts,
    dataDir,
  };
}
