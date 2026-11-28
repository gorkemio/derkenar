import fs from 'node:fs';
import path from 'node:path';

export interface AppConfig {
  evrenApiKey: string;
  evrenBaseUrl: string;
  port: number;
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
  const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR ?? './data');

  return {
    evrenApiKey,
    evrenBaseUrl,
    port,
    dataDir,
  };
}
