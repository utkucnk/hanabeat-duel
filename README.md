# 🌸 Hanabeat Duel

Pembe bir Japon tahta baskısının içinde geçen, tarayıcıda çalışan ritim oyunu. Çiçekler düşerken ritmi yakala, melodiyi sen çal.

**[▶ Hemen oyna](https://utkucnk.github.io/hanabeat-duel/)**

![Açılış ekranı](docs/menu.jpg)

## Nasıl oynanır?

Kapıda asılı dilek tahtalarından birine tıkla. Tahtadaki çiçek sayısı zorluğu gösterir, rekorun da tahtaya mühürlenir.

Renkli çiçekler dört şeritten düşer. Çiçek alttaki beyaz çiçeğin üstüne oturduğu anda o şeridin tuşuna bas:

| Şerit | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Tuş | `D` | `F` | `J` | `K` |

Telefonda şeride dokunman yeterli. `Esc` oyunu duraklatır.

- Nota kaçırırsan melodi kısılır, tutturunca geri gelir.
- Kombo büyüdükçe kazandığın puan artar.
- Bluetooth kulaklık kullanıyorsan şarkı sonunda önerilen gecikme düzeltmesini uygula.

![Oyun ekranı](docs/oyun.jpg)

## Özellikler

- Üç zorluk: Kolay, Normal, Zor
- Tamamı kodla üretilen müzik, ses dosyası yok
- Tahta baskısı (ukiyo-e) tarzında, tamamı kodla çizilen sahne ve menü, resim dosyası yok
- Bilgisayar ve telefon desteği
- Zorluk başına rekor kaydı

## Nasıl çalışıyor?

Şarkının notaları [`js/song.js`](js/song.js) içinde veri olarak yazılı. Müzik de düşen çiçekler de bu tek kaynaktan üretildiği için ikisi her zaman uyumlu kalır.

| Dosya | Görevi |
|---|---|
| [`js/song.js`](js/song.js) | Melodi, akorlar ve davul desenleri |
| [`js/audio.js`](js/audio.js) | Web Audio ile sesi üretir, çalar ve zamanı tutar |
| [`js/chart.js`](js/chart.js) | Melodiyi zorluğa göre düşen notalara çevirir |
| [`js/judge.js`](js/judge.js) | Vuruşları değerlendirir, puanı ve komboyu tutar |
| [`js/game.js`](js/game.js) | Oyun alanı, girdiler ve efektler |
| [`js/print.js`](js/print.js) | Tahta baskısı görünümünün çizim araçları: hat, renk, kâğıt dokusu, mühür |
| [`js/scene.js`](js/scene.js) | Arka plandaki manzara: torii kapısı, dağ, deniz, fenerler |
| [`js/menu.js`](js/menu.js) | Kapıya asılı tabela, dilek tahtaları ve ayarlar muskası |
| [`js/main.js`](js/main.js) | Ekranlar, ayarlar ve ana döngü |

## Bilgisayarında çalıştır

Kurulum gerekmez. Depoyu indir ve `index.html` dosyasını tarayıcıda aç.

## Yol haritası

- [x] Tek şarkıyla oynanabilen temel oyun
- [ ] Anime karakterleri ve özel saldırı sahneleri
- [ ] Bilgisayara karşı düello
- [ ] Linkle arkadaş davet edip online düello

## Kullanılan teknolojiler

HTML, CSS ve JavaScript. Kütüphane ya da derleme adımı yok.
