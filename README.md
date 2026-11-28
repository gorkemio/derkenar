<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png" />
    <img src="docs/assets/banner-light.png" alt="Derkenar" width="420" />
  </picture>
</p>

<p align="center">
  PDF'leri ve defter fotoğraflarını okunabilir, sorgulanabilir ve dinlenebilir hâle getiren,<br />
  yerelde çalışan Türkçe ders notu stüdyosu.
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-18181b?style=flat-square&logo=react&logoColor=61dafb" />
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7.0-18181b?style=flat-square&logo=typescript&logoColor=3178c6" />
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-18181b?style=flat-square&logo=vite&logoColor=9135ff" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-18181b?style=flat-square&logo=tailwindcss&logoColor=38bdf8" />
  <img alt="Hono" src="https://img.shields.io/badge/Hono-4-18181b?style=flat-square&logo=hono&logoColor=ff5b11" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-%E2%89%A522.13-18181b?style=flat-square&logo=nodedotjs&logoColor=5fa04e" />
  <a href="LICENSE"><img alt="Lisans: MIT" src="https://img.shields.io/badge/Lisans-MIT-18181b?style=flat-square" /></a>
</p>

<p align="center">
  <img src="docs/screenshots/okuyucu.png" alt="Derkenar okuyucu ve ses stüdyosu" width="100%" />
</p>

---

> **Derkenar**, eski kitaplarda sayfa kenarına düşülen açıklama notunun adıdır. Uygulama da tam olarak bunu yapar: notunu okurken yanında durur, sorularını sayfa atfıyla yanıtlar ve konuyu iki sunuculu kısa bir podcast olarak anlatır.

## İçindekiler

- [Neler yapabilir?](#neler-yapabilir)
- [Ekran görüntüleri](#ekran-görüntüleri)
- [Nasıl çalışır?](#nasıl-çalışır)
- [Kurulum](#kurulum)
- [Kullanım](#kullanım)
- [Proje yapısı](#proje-yapısı)
- [API](#api)
- [Geliştirme](#geliştirme)
- [Lisans](#lisans)

## Neler yapabilir?

| | |
|---|---|
| **📄 OCR ve şema çıkarımı** | PDF (en fazla 20 sayfa), PNG/JPG/WEBP defter fotoğrafı, Markdown veya düz metin yükle. Metin sayfa sayfa çıkarılır; akış şemaları ve grafikler temizlenmiş **SVG** olarak ayrıca saklanır. |
| **🔎 Anlamsal arama** | Türkçe gömme modeliyle dizinlenen parçalar arasında vektör araması yapılır, adaylar yeniden sıralayıcıyla puanlanır. |
| **💬 Kaynaklı sohbet** | Sorular yalnızca belgedeki parçalara dayanarak yanıtlanır. Her iddianın yanında sayfa çipi bulunur; üzerine gelince alıntı açılır, tıklayınca okuyucu o sayfaya gider. |
| **🎙️ Mini podcast ve sesli özet** | Belgeden iki sunuculu bir sohbet ya da tek sesli bir özet senaryosu yazılır, Türkçe seslerle (Deniz, Ece, Emre, Kaan) 48 kHz olarak seslendirilir. Transkript sesle senkron ilerler. |
| **⌘K komut paleti** | Belgeler arasında geçiş, "bu belgeye sor", kaynak ekleme ve tema değiştirme klavyeden yapılır. |
| **🌗 Açık / koyu tema** | Sistem tercihini izler; iki tema da aynı özenle tasarlandı. Dar ekranlarda düzen kendini toparlar. |

## Ekran görüntüleri

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/kaynakli-sohbet.png" alt="Kaynaklı sohbet" /></td>
    <td width="50%"><img src="docs/screenshots/ses-studyosu.png" alt="Ses stüdyosu" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Kaynaklı sohbet</b> · işlem adımları ve sayfa atıflı yanıt</sub></td>
    <td align="center"><sub><b>Ses stüdyosu</b> · sunucu seçimi ve senkron transkript</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/diyagramlar.png" alt="Diyagramlar" /></td>
    <td width="50%"><img src="docs/screenshots/komut-paleti.png" alt="Komut paleti" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Diyagramlar</b> · belgeden çıkarılan SVG şemalar</sub></td>
    <td align="center"><sub><b>Komut paleti</b> · ⌘K ile her yerden soru sor</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/bos-ekran.png" alt="İlk açılış" /></td>
    <td width="50%" align="center"><img src="docs/screenshots/mobil.png" alt="Mobil görünüm" width="46%" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>İlk açılış</b> · sürükle-bırak ve işlem hattı</sub></td>
    <td align="center"><sub><b>Mobil</b> · daraltılmış kütüphane ve yüzen oynatıcı</sub></td>
  </tr>
</table>

## Nasıl çalışır?

Derkenar, [EVREN LLM Gateway](https://evren.ssyz.org.tr) üzerinden sunulan açık modelleri bir araya getirir:

```mermaid
flowchart LR
    A[PDF / görsel / md] -->|dots-ocr · deepseek-ocr-2| B[Sayfa metni + SVG şemalar]
    B -->|parçalama| C[(SQLite)]
    C -->|qwen3-embedding-8b| D[Vektör araması]
    D -->|qwen3-reranker-8b| E[En alakalı parçalar]
    E -->|gemma-4-31b · glm-5.3| F[Sayfa atıflı yanıt]
    E -->|gemma-4-31b · glm-5.3| G[Podcast senaryosu]
    G -->|voxcpm2 · 48 kHz| H[WAV + zaman damgalı transkript]
```

| Aşama | Model | Uç nokta |
|---|---|---|
| OCR ve şema çıkarımı | `dots-ocr`, `deepseek-ocr-2` | `POST /v1/ocr` |
| Gömme (1024 boyut, Matryoshka) | `qwen3-embedding-8b` | `POST /v1/embeddings` |
| Yeniden sıralama | `qwen3-reranker-8b` | `POST /v1/rerank` |
| Yanıt ve senaryo | `gemma-4-31b` (hızlı), `glm-5.3` (derin akıl yürütme) | `POST /v1/chat/completions` |
| Seslendirme | `voxcpm2` (`deniz`, `ece`, `emre`, `kaan`) | `POST /v1/audio/speech` |

Ses parçaları `ffmpeg` gerektirmeden, saf TypeScript ile tek bir WAV dosyasında birleştirilir; her repliğin başlangıç ve bitiş zamanı transkripte yazılır. Belgeler, parçalar, vektörler ve bölümler Node'un yerleşik `node:sqlite` modülüyle yerel bir veritabanında tutulur, dışarıya yalnızca EVREN API çağrıları gider.

## Kurulum

**Gereksinimler**

- Node.js **22.13** veya üzeri (yerleşik `node:sqlite` için)
- [pnpm](https://pnpm.io)
- Bir EVREN API anahtarı: [evren.ssyz.org.tr/api-keys](https://evren.ssyz.org.tr/api-keys)

**Adımlar**

```bash
git clone https://github.com/gorkemio/derkenar.git
cd derkenar
pnpm install
cp .env.example .env
```

`.env` dosyasını açıp anahtarını yaz:

```ini
EVREN_API_KEY=evren_llm_...

# İsteğe bağlı
EVREN_BASE_URL=https://evren-llmapi.ssyz.org.tr/v1
PORT=3001
DATA_DIR=./data
```

Geliştirme sunucusunu başlat:

```bash
pnpm dev
```

Arayüz [http://localhost:5173](http://localhost:5173) adresinde açılır; API `3001` portunda çalışır ve Vite tarafından `/api` ile `/media` yollarına yönlendirilir.

İlk açılışta EVREN kullanım şartlarını onaylaman istenir; sol paneldeki **Şartları onayla** düğmesi bunu bir kez yapman için yeterli.

## Kullanım

1. **Kaynak ekle** — Dosyayı ilk açılış ekranına sürükle ya da sol paneldeki *Kaynak ekle* düğmesini kullan. Şema içeren belgeler için `dots-ocr`, uzun düz metinler için `deepseek-ocr-2` seç.
2. **Oku** — *Okuyucu* sekmesinde sayfalar arasında gez; metindeki şema çiplerine tıklayınca *Diyagramlar* sekmesine geçilir.
3. **Sor** — *Ara & Sor* sekmesinde soru yaz. Kapsamı "bu belge" ile "tüm kütüphane" arasında değiştirebilir, yalnızca ilgili parçaları görmek için *Sadece ara*'yı kullanabilirsin.
4. **Dinle** — *Stüdyo* panelinden biçimi, sunucu seslerini, uzunluğu ve konuşma hızını seç. Hazır olan bölüm WAV ve Markdown transkript olarak indirilebilir.

**Klavye kısayolları**

| Kısayol | İşlev |
|---|---|
| <kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>K</kbd> | Komut paleti |
| <kbd>Enter</kbd> | Soruyu gönder |
| <kbd>Shift</kbd> + <kbd>Enter</kbd> | Yeni satır |
| <kbd>←</kbd> <kbd>→</kbd> | Sekmeler arasında geçiş (sekme odaktayken) · oynatıcıda 5 sn ileri/geri |
| <kbd>Space</kbd> | Oynat / duraklat (dalga formu odaktayken) |

## Proje yapısı

```
derkenar/
├── src/
│   ├── client/                 # React 19 + Tailwind 4 arayüzü
│   │   ├── components/
│   │   │   ├── brand/          # Derkenar logosu
│   │   │   ├── ui/             # Düğme, oynatıcı, transkript, atıf, komut paleti vb.
│   │   │   ├── DocumentReader.tsx
│   │   │   ├── SearchAndQA.tsx
│   │   │   ├── PodcastStudio.tsx
│   │   │   └── Sidebar.tsx
│   │   ├── lib/                # Tema, dalga formu çözümleme, yardımcılar
│   │   └── styles.css          # Tasarım token'ları (açık/koyu)
│   ├── server/                 # Hono API sunucusu
│   │   ├── services/           # Belge, arama ve ses servisleri
│   │   ├── evrenClient.ts      # EVREN Gateway istemcisi (yeniden deneme, kota)
│   │   ├── db.ts               # node:sqlite şeması
│   │   ├── wavBuilder.ts       # PCM → WAV birleştirme
│   │   └── __tests__/
│   └── shared/types.ts         # İstemci ve sunucunun ortak tipleri
├── public/favicon.svg
└── docs/                       # README görselleri
```

## API

| Yöntem | Yol | Açıklama |
|---|---|---|
| `GET` | `/api/status` | Anahtar, şart onayı ve günlük kota durumu |
| `POST` | `/api/terms/accept` | EVREN kullanım şartlarını onaylar |
| `GET` | `/api/documents` | Belge listesi |
| `POST` | `/api/documents` | Belge yükler (`multipart/form-data`: `file`, `ocrModel`, `title?`) |
| `GET` | `/api/documents/:id` | Sayfalar ve diyagramlarla belge ayrıntısı |
| `DELETE` | `/api/documents/:id` | Belgeyi ve bağlı tüm verileri siler |
| `POST` | `/api/search` | Anlamsal arama (`query`, `documentId?`, `topK?`) |
| `POST` | `/api/qa` | Kaynaklı yanıt (`query`, `documentId?`, `model`) |
| `GET` | `/api/documents/:id/audio` | Belgenin bölümleri |
| `POST` | `/api/documents/:id/audio` | Podcast veya sesli özet üretir |
| `DELETE` | `/api/audio/:audioId` | Bölümü siler |
| `GET` | `/media/audio/:filename` | WAV dosyası |

## Geliştirme

```bash
pnpm dev      # API + arayüz (eşzamanlı, izleme modunda)
pnpm test     # Vitest birim ve entegrasyon testleri
pnpm build    # Tip denetimi + üretim derlemesi (dist/client)
pnpm start    # Derlenmiş arayüzü ve API'yi tek süreçte sunar
```

Arayüz bileşenleri [shadcn/ui](https://ui.shadcn.com) ve [21st.dev](https://21st.dev) topluluk bileşenleri temel alınarak projenin tasarım diline uyarlandı; kaynak atıf bileşeni [Kokonut UI](https://kokonutui.com) (MIT) üzerine kuruludur.

## Lisans

[MIT](LICENSE) © 2026 Görkem İnanç Özdemir
