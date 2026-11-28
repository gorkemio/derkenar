import type { MiddlewareHandler } from 'hono';

const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Sunucunun geri döngü (loopback) dışında bir arayüze bağlanıp bağlanmadığını söyler. */
export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  // Yalnızca gerçek 127.x.x.x adresleri: "127.saldirgan.com" gibi adlar geçmemeli.
  return LOOPBACK_HOSTNAMES.has(h) || h.endsWith('.localhost') || /^127(?:\.\d{1,3}){3}$/.test(h);
}

function hostnameAllowed(hostname: string, extra: ReadonlySet<string>): boolean {
  const h = hostname.toLowerCase();
  return isLoopbackHost(h) || extra.has(h);
}

function forbidden(message: string): Response {
  return new Response(JSON.stringify({ error: { code: 'forbidden', message } }), {
    status: 403,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/**
 * Derkenar kimlik doğrulaması olmayan, yerelde çalışan bir uygulamadır. Bu ara katman:
 * - Host başlığını doğrular (DNS rebinding ile yabancı bir alan adından okunmayı engeller),
 * - durum değiştiren isteklerde Origin / Sec-Fetch-Site başlığını doğrular (CSRF).
 *
 * `allowedHosts`, HOST=0.0.0.0 ile yerel ağa açıldığında kullanılacak ek ana makine adlarıdır.
 */
export function localOriginGuard(options: { allowedHosts?: readonly string[] } = {}): MiddlewareHandler {
  const extra = new Set((options.allowedHosts ?? []).map((h) => h.trim().toLowerCase()).filter(Boolean));

  return async (c, next) => {
    // @hono/node-server isteğin URL'sini Host başlığından kurar.
    if (!hostnameAllowed(new URL(c.req.url).hostname, extra)) {
      return forbidden('Bu ana makine adına izin verilmiyor.');
    }

    if (!SAFE_METHODS.has(c.req.method.toUpperCase())) {
      const origin = c.req.header('origin');
      if (origin !== undefined) {
        let originHost: string | null = null;
        try {
          const u = new URL(origin);
          if (u.protocol === 'http:' || u.protocol === 'https:') originHost = u.hostname;
        } catch {
          // "null" ya da bozuk Origin
        }
        if (!originHost || !hostnameAllowed(originHost, extra)) {
          return forbidden('Başka bir siteden gelen isteğe izin verilmiyor.');
        }
      } else {
        const site = c.req.header('sec-fetch-site');
        if (site === 'cross-site' || site === 'same-site') {
          return forbidden('Başka bir siteden gelen isteğe izin verilmiyor.');
        }
      }
    }

    await next();
  };
}
