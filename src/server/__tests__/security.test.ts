import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { AppDatabase } from '../db.js';
import type { EvrenGateway } from '../evrenClient.js';
import { isLoopbackHost } from '../security.js';

function gateway(onAccept: () => void): EvrenGateway {
  return {
    isConfigured: true,
    baseUrl: 'https://example.test/v1',
    getLastDailyRemainingTokens: () => null,
    async acceptTerms(version: number) {
      onAccept();
      return { acceptedVersion: version, acceptedAt: new Date().toISOString() };
    },
  } as unknown as EvrenGateway;
}

describe('yerel köken koruması', () => {
  let tmpDir: string;
  let db: AppDatabase;
  let accepted: number;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'derkenar-sec-'));
    db = new AppDatabase(tmpDir);
    accepted = 0;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const app = () => createApp({ db, evren: gateway(() => accepted++) });
  const accept = (headers: Record<string, string>, url = 'http://localhost:3001/api/terms/accept') =>
    app().request(url, { method: 'POST', headers: { 'Content-Type': 'text/plain', ...headers }, body: '{"version":1}' });

  it('başka siteden gelen basit POST isteğini (CSRF) reddeder', async () => {
    const res = await accept({ Origin: 'https://saldirgan.example' });
    expect(res.status).toBe(403);
    expect(accepted).toBe(0);
  });

  it('Origin olmadan cross-site Sec-Fetch-Site isteğini reddeder', async () => {
    const res = await accept({ 'Sec-Fetch-Site': 'cross-site' });
    expect(res.status).toBe(403);
    expect(accepted).toBe(0);
  });

  it('"null" Origin isteğini reddeder', async () => {
    const res = await accept({ Origin: 'null' });
    expect(res.status).toBe(403);
  });

  it('yerel arayüzden (Vite proxy dahil) gelen isteği kabul eder', async () => {
    expect((await accept({ Origin: 'http://localhost:5173' }, 'http://127.0.0.1:3001/api/terms/accept')).status).toBe(200);
    expect((await accept({ Origin: 'http://127.0.0.1:3001', 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200);
    expect(accepted).toBe(2);
  });

  it('yabancı Host başlığını (DNS rebinding) okuma isteklerinde bile reddeder', async () => {
    const res = await app().request('http://saldirgan.example:3001/api/documents');
    expect(res.status).toBe(403);
    const rebind = await app().request('http://127.saldirgan.example:3001/api/notes');
    expect(rebind.status).toBe(403);
  });

  it('ALLOWED_HOSTS ile verilen ağ adresine izin verir', async () => {
    const lan = createApp({ db, evren: gateway(() => {}), allowedHosts: ['192.168.1.20'] });
    expect((await lan.request('http://192.168.1.20:3001/api/documents')).status).toBe(200);
  });

  it('çerçeveye alınmayı engelleyen başlıkları gönderir', async () => {
    const res = await app().request('http://localhost:3001/api/documents');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('büyük JSON gövdesini belleğe almadan 413 ile reddeder', async () => {
    const res = await app().request('http://localhost:3001/api/notes/x', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Content-Length': String(5 * 1024 * 1024) },
      body: 'x'.repeat(5 * 1024 * 1024),
    });
    expect(res.status).toBe(413);
  });

  it('loopback adlarını doğru tanır', () => {
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('::1')).toBe(true);
    expect(isLoopbackHost('0.0.0.0')).toBe(false);
    expect(isLoopbackHost('127.evil.com')).toBe(false);
  });
});
