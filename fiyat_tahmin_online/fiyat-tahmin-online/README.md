# Fiyat Tahmin 1v1 — Online (Farklı Cihazlardan)

45 özel görselli, **farklı cihazlardan (telefon / bilgisayar)** oda kodu ile gerçek zamanlı 1v1 oynanan fiyat tahmin oyunu.

## Özellikler
- **Oda Koduyla Eşleşme:** 4 haneli kod (`ABCD`) ile oda oluştur, arkadaşına at, saniyesinde kapışın.
- **Eşzamanlı Gizli Tahmin:** İki oyuncu kendi cihazından fiyat girer; iki taraf da kilitlemeden kimse diğerinin tahminini göremez.
- **45 Görsel + Sıfır Tekrar (Sunucu Tarafında):** Her yeni oyun başladığında, bir önceki oyunda çıkan **hiçbir görsel** yeni oyunda tekrar çıkmaz.
- **Hızlı Tur Seçimi:** 5, 8 veya 10 turluk maçlar.

## Çalıştırma (Bilgisayarda)

1. Terminali bu klasörde aç ve paketleri yükle:
   ```bash
   npm install
   ```
2. Sunucuyu başlat:
   ```bash
   npm start
   ```
3. Tarayıcıdan `http://localhost:3000` adresini aç.

### Aynı Wi-Fi'daki Telefon / Başka Bilgisayardan Bağlanmak
- Bilgisayarının yerel IP adresini öğren (Windows: `ipconfig`, Mac/Linux: `ifconfig`).
- Arkadaşın aynı Wi-Fi'da tarayıcıdan `http://<IP_ADRESIN>:3000` adresini açsın (ör. `http://192.168.1.25:3000`).

### Farklı Şehir / İnternet Üzerinden Oynamak (Ücretsiz)
Bu klasörü bir GitHub reposuna yükleyip **Render** veya **Railway** gibi bir platforma bağlayarak 2 dakikada canlı URL alabilirsin (Start Command: `npm start`). Ardından arkadaşınla linki paylaşıp istediğin yerden oynayabilirsin.
