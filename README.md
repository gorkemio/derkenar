<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png" />
    <img src="docs/assets/banner-light.png" alt="Derkenar" width="420" />
  </picture>
</p>

<p align="center">
  <b>Ders notlarını oku, kenarına sor, sohbet olarak dinle.</b><br />
  <sub>PDF'leri ve defter fotoğraflarını okunabilir, sayfa atıflı sorgulanabilir ve dinlenebilir hâle getiren, yerelde çalışan Türkçe ders notu stüdyosu.</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-e8a94b?style=flat-square&labelColor=0e0d0c&logo=nodedotjs&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/React-19-e8a94b?style=flat-square&labelColor=0e0d0c&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Hono-API-e8a94b?style=flat-square&labelColor=0e0d0c&logo=hono&logoColor=white" alt="Hono" />
  <img src="https://img.shields.io/badge/SQLite-yerel-e8a94b?style=flat-square&labelColor=0e0d0c&logo=sqlite&logoColor=white" alt="SQLite, yerel" />
  <img src="https://img.shields.io/badge/lisans-MIT-e8a94b?style=flat-square&labelColor=0e0d0c" alt="MIT lisansı" />
</p>

<p align="center">
  <a href="#neler-yapabilir">Özellikler</a> ·
  <a href="#ekran-görüntüleri">Ekranlar</a> ·
  <a href="#nasıl-çalışır">Nasıl çalışır?</a> ·
  <a href="#kurulum">Kurulum</a> ·
  <a href="#kullanım">Kullanım</a> ·
  <a href="#geliştirme">Geliştirme</a>
</p>

<br />

<p align="center">
  <img src="docs/screenshots/oda.png" alt="Dinleme odası: solda ebru kapak ve oynatıcı, sağda şarkı sözü gibi akan transkript" width="100%" />
  <br />
  <sub><b>Dinleme odası</b> · şarkı sözü gibi akan transkript</sub>
</p>

<br />

> [!NOTE]
> **Derkenar**, eski yazmalarda sayfa kenarına düşülen açıklama notunun adıdır. Uygulama da bunu yapar: belge sahnede kalır, sorduğun sorular ve yanıtlar sayfanın kenarına düşer, her yanıt dayandığı paragrafı gösterir. Notu bir de iki sunuculu kısa bir sohbet olarak dinleyebilirsin.

## Neler yapabilir?

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>📖&nbsp; Oku</h3>
      PDF (en çok 20 sayfa), defter fotoğrafı, Markdown ya da düz metin ekle. Metin sayfa sayfa çıkarılır, şemalar metindeki yerinde temizlenmiş SVG şekiller olarak durur. Fihrist, okuma boyutu ve iki tema (Gece, Kâğıt) okumayı kolaylaştırır.
    </td>
    <td width="50%" valign="top">
      <h3>✍️&nbsp; Kenara sor</h3>
      Sorular yalnızca belgedeki parçalara dayanarak, yazılırken akarak yanıtlanır. Yanıttaki harfli atıfların üzerine gelince sayfadaki paragraf işaretlenir, tıklayınca sayfa oraya kayar. Bir pasajı seçip <b>Açıkla</b>, <b>Sor</b> ya da <b>Not düş</b> diyebilirsin; bütün notlar saklanır.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎧&nbsp; Dinle</h3>
      Belgeden iki sunuculu bir sohbet ya da tek sesli bir özet üret. Dört Türkçe ses (Deniz, Ece, Emre, Kaan) önceden dinlenebilir. Bölüm altta yüzen bir oynatıcıda çalar; açınca transkriptin şarkı sözü gibi aktığı dinleme odasına dönüşür.
    </td>
    <td width="50%" valign="top">
      <h3>🗂️&nbsp; Rafın tamamına sor</h3>
      Raf ekranından bütün belgelere aynı anda soru sorabilir, <kbd>⌘</kbd> <kbd>K</kbd> ile bütün belgelerde anlamsal arama yapabilirsin; sonuç seçilince ilgili paragraf açılır.
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>🎨&nbsp; Her belgenin kendi ebru kapağı</h3>
      Kapaklar, belge kimliğinden geleneksel ebru tekniğinin matematiğiyle üretilir: battal, gelgit, taraklı ve bülbül yuvası desenleri, beş klasik palet. Aynı belge her zaman aynı kapağı alır.
    </td>
  </tr>
</table>

## Ekran görüntüleri

<p align="center">
  <img src="docs/screenshots/okuyucu.png" alt="Belge sahnede, sorular ve yanıtlar sayfanın kenarında" width="100%" />
  <br />
  <sub><b>Okuyucu</b> · belge sahnede, sorular ve atıflı yanıtlar sayfanın kenarında</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/raf.png" alt="Raf" /><br />
      <sub><b>Raf</b> · ebru kapaklı defterler ve bütün notlara soru</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/secim-kagit.png" alt="Seçim çubuğu, Kâğıt teması" /><br />
      <sub><b>Kâğıt</b> · seçili pasaja açıkla, sor, not düş</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/yeni-bolum-kagit.png" alt="Yeni bölüm" /><br />
      <sub><b>Yeni bölüm</b> · sunucuları seç, seslerini önceden dinle</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/palet.png" alt="Komut paleti araması" /><br />
      <sub><b>⌘K</b> · bütün belgelerde anlamsal arama</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/ilk-acilis.png" alt="İlk açılış" /><br />
      <sub><b>İlk açılış</b> · dosyayı bırak ya da örnek notla dene</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/mobil.png" alt="Mobil görünüm" width="46%" /><br />
      <sub><b>Mobil</b> · dar ekranda da aynı okuma düzeni</sub>
    </td>
  </tr>
</table>

## Tasarım

- **İki tema.** Varsayılan **Gece**: sıcak siyah zemin, altın işaret rengi. **Kâğıt**: açık kâğıt, kırmızı mürekkep (sürh). "Aa" menüsünden Sistem'i de seçebilirsin. Renkler `light-dark()` ile tanımlıdır; dinleme odası her temada Gece'dir.
- **Tek vurgu rengi.** İşaret rengi yalnızca "kenara düşülen" şeylerde kullanılır: atıflar, not numaraları, etkin durum ve ana eylem.
- **Yazı.** Başlıklar Bricolage Grotesque, arayüz Instrument Sans, okuma metni Literata. Üçü de yerelden yüklenir.
- **Logo.** Baş aşağı çevrilmiş paragraf işareti (¶): kenara düşülen işaret, çift gövdeli bir "d".
- **Erişilebilirlik.** Metin renkleri iki temada da WCAG AA kontrastını karşılar. Her şey klavyeyle kullanılabilir, azaltılmış hareket tercihine uyulur.

## Nasıl çalışır?

Derkenar, [EVREN LLM Gateway](https://evren.ssyz.org.tr) üzerinden sunulan açık modelleri bir araya getirir:

```mermaid
flowchart LR
    A[PDF / görsel / md] -->|dots-ocr · deepseek-ocr-2| B[Sayfa metni + SVG şemalar]
    B -->|parçalama| C[(SQLite)]
    C -->|qwen3-embedding-8b| D[Vektör araması]
    D -->|qwen3-reranker-8b| E[En alakalı parçalar]
    E -->|gemma-4-31b · glm-5.3, akışlı| F[Atıflı yanıt → kenar notu]
    E -->|gemma-4-31b · glm-5.3| G[Bölüm senaryosu]
    G -->|voxcpm2 · 48 kHz| H[WAV + zaman damgalı transkript]
```

| Aşama | Model | Uç nokta |
|---|---|---|
| OCR ve şema çıkarımı | `dots-ocr`, `deepseek-ocr-2` | `POST /v1/ocr` |
| Gömme (1024 boyut, Matryoshka) | `qwen3-embedding-8b` | `POST /v1/embeddings` |
| Yeniden sıralama | `qwen3-reranker-8b` | `POST /v1/rerank` |
| Yanıt ve senaryo | `gemma-4-31b` (hızlı), `glm-5.3` (derin) | `POST /v1/chat/completions` |
| Seslendirme | `voxcpm2` (`deniz`, `ece`, `emre`, `kaan`) | `POST /v1/audio/speech` |

Arama sonuçları, okuyucunun kullandığı blok ayrıştırıcıyla aynı kurallarla sayfadaki paragraflara eşlenir; böylece atıflar doğru paragrafı işaretler. Ses parçaları `ffmpeg` gerektirmeden saf TypeScript ile tek bir WAV dosyasında birleştirilir. Belgeler, vektörler, notlar ve bölümler Node'un yerleşik `node:sqlite` modülüyle yerel bir veritabanında tutulur; dışarıya yalnızca EVREN API çağrıları gider.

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
HOST=127.0.0.1        # varsayılan: yalnızca bu bilgisayar
ALLOWED_HOSTS=        # HOST=0.0.0.0 ile ağa açarken bu makinenin adresi (virgülle)
```

> [!IMPORTANT]
> **Güvenlik.** Derkenar'da kimlik doğrulaması yoktur; bu yüzden sunucu varsayılan olarak yalnızca `127.0.0.1` üzerinde dinler. Başka sitelerden gelen istekler (CSRF) ve yabancı `Host` başlıkları (DNS rebinding) reddedilir. `HOST=0.0.0.0` yazarsan ağdaki herkes notlarını okuyabilir ve API kotanı kullanabilir.

Geliştirme sunucusunu başlat:

```bash
pnpm dev
```

Arayüz [http://localhost:5173](http://localhost:5173) adresinde açılır; API `3001` portunda çalışır. İlk kaynağı eklemeden önce EVREN kullanım şartlarını bir kez onaylaman istenir.

## Kullanım

1. **Kaynak ekle.** Dosyayı pencerenin herhangi bir yerine bırak ya da **Yeni kaynak**'ı kullan. Denemek için ilk açılıştaki **Örnek notla dene** yeterli.
2. **Oku.** Belge tek akışta kayar; şekiller metindeki yerinde durur. Soldaki fihristten bölümler arasında geçebilirsin.
3. **Kenara sor.** Sağdaki alana yaz ya da bir pasajı seçip **Açıkla**, **Sor** veya **Not düş** de. Atıf harflerinin üzerine gelince kaynak paragraf işaretlenir.
4. **Dinle.** Üst çubuktaki **Dinle** menüsünden yeni bölüm oluştur. Oynatıcıdaki kapağa basınca dinleme odası açılır.

<details>
<summary><b>Klavye kısayolları</b></summary>

| Kısayol | İşlev |
|---|---|
| <kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>K</kbd> | Komut paleti, arama, bu belgeye sor |
| <kbd>/</kbd> | Kenardaki soru alanına geç |
| <kbd>Enter</kbd> · <kbd>Shift</kbd> + <kbd>Enter</kbd> | Gönder · yeni satır |
| <kbd>?</kbd> | Kısayol listesi |
| <kbd>Boşluk</kbd> | Oynat, duraklat (dinleme odasında) |
| <kbd>←</kbd> <kbd>→</kbd> | 5 saniye geri, ileri (dalga formu odaktayken) |
| <kbd>Esc</kbd> | Odayı küçült, pencereyi kapat |

</details>

## Proje yapısı

<details>
<summary>Dizin ağacını göster</summary>

```
derkenar/
├── src/
│   ├── client/
│   │   ├── app/          # Kabuk, yönlendirme, uygulama durumu, görünüm ayarları
│   │   ├── design/       # Renk ve yazı token'ları, ebru motoru (JS + WebGL2), logo
│   │   ├── features/
│   │   │   ├── library/  # Raf, ilk açılış, bütün notlara soru
│   │   │   ├── reader/   # Okuyucu, dizgi, şekiller, fihrist, seçim çubuğu
│   │   │   ├── margin/   # Kenar: notlar, akan yanıt, atıflar, soru alanı
│   │   │   ├── listen/   # Oynatıcı, dinleme odası, yeni bölüm
│   │   │   ├── import/   # Kaynak ekleme ve pencereye bırakma
│   │   │   └── command/  # Komut paleti
│   │   ├── ui/           # Düğme, pencere, menü, ipucu, seçici, bildirim
│   │   └── lib/          # API istemcisi, SSE okuyucu, tema, biçimlendirme
│   ├── server/           # Hono API, EVREN istemcisi, servisler, node:sqlite, testler
│   └── shared/           # Ortak tipler ve blok ayrıştırıcı
├── public/               # Favicon, örnek not
└── docs/                 # README görselleri
```

</details>

## API

<details>
<summary>Uç noktaları göster</summary>

| Yöntem | Yol | Açıklama |
|---|---|---|
| `GET` | `/api/status` | Anahtar, şart onayı ve günlük kota |
| `POST` | `/api/terms/accept` | EVREN kullanım şartlarını onaylar |
| `GET` | `/api/documents` | Belge listesi (sayfa, şekil, bölüm, not sayılarıyla) |
| `POST` | `/api/documents/stream` | Belge ekler; aşamaları SSE ile bildirir |
| `GET` · `DELETE` | `/api/documents/:id` | Belge ayrıntısı · silme |
| `POST` | `/api/qa/stream` | Soru ya da açıklama; arama, sıralama, kaynaklar ve akan yanıt (SSE), sonunda not |
| `POST` | `/api/search` | Anlamsal arama; sonuçlar paragraf eşlemesiyle |
| `GET` · `POST` | `/api/documents/:id/notes` | Belgenin notları · kişisel not ekleme |
| `GET` | `/api/notes` | Rafa sorulan sorular |
| `PATCH` · `DELETE` | `/api/notes/:id` | Not düzenleme · silme |
| `GET` | `/api/documents/:id/audio` | Belgenin bölümleri |
| `POST` | `/api/documents/:id/audio/stream` | Bölüm üretir; senaryo, seslendirme ve birleştirme aşamaları (SSE) |
| `DELETE` | `/api/audio/:id` | Bölümü siler |
| `GET` | `/api/voices/:voice/sample` | Ses örneği (ilk istekte üretilir, önbelleğe alınır) |
| `GET` | `/media/audio/:filename` | WAV dosyası (aralıklı istek desteğiyle) |

Eski tek parça uç noktalar (`POST /api/documents`, `POST /api/qa`, `POST /api/documents/:id/audio`) da çalışmaya devam eder.

</details>

## Geliştirme

```bash
pnpm dev      # API + arayüz (izleme modunda)
pnpm test     # Vitest: sunucu, akışlar, paragraf eşlemesi, ebru motoru
pnpm build    # Tip denetimi + üretim derlemesi (dist/client)
pnpm start    # Derlenmiş arayüzü ve API'yi tek süreçte sunar
```

Arayüz bileşenleri Radix ve cmdk üzerine kuruludur; ikonlar Phosphor'dandır. Ebru motoru Aubrey Jaffer'in [matematiksel ebru](https://people.csail.mit.edu/jaffer/Marbling/) çalışmasına dayanır.

## Lisans

[MIT](LICENSE) © 2026 Görkem İnanç Özdemir

<p align="center"><sub>¶ kenara düşülen not</sub></p>
