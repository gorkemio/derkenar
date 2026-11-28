# Transformer ve RAG: Hafta 5 ders notu

## 1. Öz-dikkat neden önemli?

Tekrarlayan sinir ağları (RNN) metni kelime kelime, sırayla işler. Bu yüzden uzun cümlelerde baştaki bilgi sona ulaşana kadar zayıflar ve eğitim paralelleştirilemez. 2017'de tanıtılan **Transformer** mimarisi bu darboğazı öz-dikkat (self-attention) mekanizmasıyla aşar: her kelime, cümledeki diğer bütün kelimelere aynı anda bakabilir.

Öz-dikkatte her kelime üç vektöre dönüştürülür: **Sorgu (Query)**, **Anahtar (Key)** ve **Değer (Value)**. Bir kelimenin sorgusu diğer kelimelerin anahtarlarıyla karşılaştırılır; benzerlik ne kadar yüksekse o kelimenin değeri sonuca o kadar çok katkı verir.

> Kısaca: dikkat, "bu kelimeyi anlamak için hangi kelimelere bakmalıyım?" sorusunun öğrenilmiş cevabıdır.

## 2. Çok başlı dikkat

Tek bir dikkat hesabı, ilişkilerin yalnızca bir türünü yakalayabilir. Çok başlı dikkat (multi-head attention) aynı hesabı farklı öğrenilmiş izdüşümlerle paralel olarak birkaç kez yapar. Bir baş öznenin yükleme bağını, bir başkası zamirlerin neyi işaret ettiğini öğrenebilir.

- Her baş kendi Sorgu, Anahtar ve Değer matrislerine sahiptir.
- Başların çıktıları birleştirilip tek bir katmandan geçirilir.
- Konum bilgisi, kelime gömmelerine eklenen konum kodlamalarıyla verilir.

## 3. Geri getirme destekli üretim (RAG)

Büyük dil modelleri eğitim verisinde görmedikleri ya da yanlış hatırladıkları bilgileri kendinden emin bir dille uydurabilir. Buna halüsinasyon denir. RAG yaklaşımı, yanıt üretmeden önce harici bir bilgi tabanından ilgili belgeleri çekerek modeli bu belgelere dayanmaya zorlar.

Tipik bir RAG hattı iki aşamalıdır:

1. **Aday bulma:** Soru ve belge parçaları aynı gömme modeliyle vektöre çevrilir; soruya en yakın 20 parça kosinüs benzerliğiyle seçilir.
2. **Yeniden sıralama:** Bir yeniden sıralayıcı (reranker) soru ile her aday parçayı birlikte okuyarak ince bir alaka puanı verir; en alakalı beş parça modele kaynak olarak sunulur.

Model, yanıtındaki her iddianın yanında hangi kaynağa dayandığını gösterdiğinde öğrenci yanıtı belgedeki ilgili paragrafla karşılaştırabilir. İyi bir RAG sisteminin amacı yalnızca doğru yanıt vermek değil, doğrulanabilir yanıt vermektir.

## 4. Matryoshka gömmeleri ve maliyet

Matryoshka temsil öğrenmesiyle eğitilen gömme modelleri, tek bir modelden farklı boyutlarda vektör üretebilir. Vektörün ilk 256 boyutu kaba bir temsil, ilk 1024 boyutu daha ince bir temsil taşır. Böylece 4096 boyut yerine 1024 boyut kullanmak depolama ve arama maliyetini yaklaşık dörtte bire indirirken doğrulukta yalnızca küçük bir kayba yol açar.

## 5. Sınav için hatırlatma

- Öz-dikkatin RNN'lere göre iki üstünlüğü: uzun mesafeli bağlar ve paralel eğitim.
- RAG halüsinasyonu ortadan kaldırmaz; modeli kaynağa bağlayarak azaltır ve denetlenebilir kılar.
- Yeniden sıralama, vektör aramasının kaçırdığı ince anlam farklarını yakalar.
