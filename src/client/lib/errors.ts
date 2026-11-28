/** Sunucudan gelen hata: kod, Türkçe ileti ve gerekiyorsa kullanım şartı sürümü. */
export class ClientApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requiredTermsVersion?: number;

  constructor(status: number, code: string, message: string, requiredTermsVersion?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.requiredTermsVersion = requiredTermsVersion;
  }
}

export async function errorFromResponse(res: Response): Promise<ClientApiError> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const err = (data.error ?? {}) as Record<string, unknown>;
  return new ClientApiError(
    res.status,
    typeof err.code === 'string' ? err.code : `http_${res.status}`,
    typeof err.message === 'string' ? err.message : `İstek tamamlanamadı (${res.status}).`,
    typeof err.requiredTermsVersion === 'number' ? err.requiredTermsVersion : undefined,
  );
}

/** Kullanıcıya gösterilecek kısa hata metni. */
export function humanError(err: unknown, fallback = 'Bir şeyler ters gitti. Yeniden dene.'): string {
  if (err instanceof ClientApiError) {
    if (err.code === 'terms_not_accepted') return 'Devam etmeden önce EVREN kullanım şartlarını onaylaman gerekiyor.';
    if (err.code === 'api_key_missing' || err.code === 'not_configured' || err.code === 'missing_api_key') {
      return 'EVREN API anahtarı tanımlı değil. Proje kökündeki .env dosyasına EVREN_API_KEY ekleyip sunucuyu yeniden başlat.';
    }
    return err.message;
  }
  if (err instanceof TypeError) return 'Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.';
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
