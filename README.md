# Bilgi Küpü — Bilmece Oyunu

Next.js App Router, Tailwind CSS ve SQLite kullanan aile bilmece oyunu. Arayüz Türkçedir. İlk çalıştırmada beş örnek bilmece eklenir.

## 1. Kurulum

Gereksinimler: Node.js 20.9+ ve npm.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Oyunu `http://localhost:3000`, parola korumalı yönetim ekranını `http://localhost:3000/admin` adresinde açın. Oyunun ana sayfasında yönetim bağlantısı bulunmaz.

Geliştirme için `.env.local` içindeki `ADMIN_PASSWORD` değerini `gogo123` yapabilirsiniz. Bu parola yalnızca yerel deneme içindir; **yayına alırken en az 12 karakterlik benzersiz ve güçlü bir parola belirleyip sunucunun ortam değişkeni olarak ayarlayın.** `.env.local` Git'e eklenmez.

`ADMIN_SESSION_SECRET` en az 32 karakter olmalıdır. Yerel bir değer üretmek için:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Çıktıyı `.env.local` içine yazın. Yayın ortamında da `ADMIN_PASSWORD` ve `ADMIN_SESSION_SECRET` değerlerini sunucu/hosting ortam değişkenleri olarak tanımlayın; `.env.local` dosyasını deploy etmeyin. Production'da 12 karakterden kısa yönetici parolası kabul edilmez.

Production kontrolü ve çalıştırma:

```powershell
npm run typecheck
npm run build
npm start
```

## 2. Proje yapısı

```text
src/
  app/
    admin/page.tsx
    api/
      admin/
        login/route.ts
        logout/route.ts
        questions/route.ts
        session/route.ts
      leaderboard/route.ts
      sessions/route.ts
      answers/route.ts
      questions/route.ts
    globals.css
    layout.tsx
    page.tsx
  components/
    admin.tsx
    game.tsx
  lib/
    admin-auth.ts
    countries.ts
    db.ts
data/
  riddles.db       # İlk istek sırasında oluşturulur, Git'e eklenmez.
```

## 3. Veritabanı

`src/lib/db.ts`, `better-sqlite3` ile proje kökündeki `data/riddles.db` dosyasını açar, tabloları oluşturur ve `questions` tablosu boşsa başlangıç bilmecelerini ekler. Her `game_sessions` satırı oyuncu adı, isteğe bağlı ülke kodu ve oyun için karıştırılmış sabit soru sırasını saklar. `session_answers` her oturumun biricik soru cevabını tutar; `questions` tablosundaki doğru/yanlış sayaçları da yanıt başına bir kez artar. Sunucuda `data/` kalıcı disk olmalıdır.

## 4. Oyun ve kaldığı yerden devam etme

`src/components/game.tsx` ilk ziyarette kullanıcı adını ister ve bu cihazda `localStorage`'da saklar. Yeni oyun başladığında sunucu soru listesini karıştırıp oturumla birlikte kaydeder; sayfa yenilense bile aynı sıra ve cevaplar geri yüklenir. Yeni oturum yeni karışık sıra üretir.

## 5. Skor tablosu ve gizlilik

Ana sayfadaki skor tablosu, kullanıcı adına göre tüm oturumlardaki toplam doğru cevabı gösterir; eşitlikte cevap başarı oranı kullanılır. Ülke seçimi isteğe bağlıdır ve seçilirse bayrak gösterilir. IP adresi toplanmaz veya saklanmaz. Kullanıcı adı doğrulanmadığı için aynı adı yazan kişiler aynı sıralama kaydında birleşebilir; skorlar da kimlik doğrulama olmadığı için güvenilir/ödüllü yarışma skoru sayılmamalıdır.

## 6. Yönetim ekranı

`/admin` doğrudan adres çubuğuna yazılarak açılır; ana sayfada bağlantı yoktur. Parola girişi olmadan yönetim API'lerine erişilemez. Panelden oyun oturumu başına soru adedi ayarlanabilir; istenen sayı havuzdaki soru sayısından yüksekse havuzdaki tüm sorular kullanılır. Ayar yalnızca yeni oturumlara uygulanır; başlamış oturumlar kayıtlı soru listesini korur. Yönetici oturumu `HttpOnly`, `SameSite=Strict` cookie ile tutulur ve 8 saat sonra sona erer.

Kayıtlı bilmeceler yönetim panelinde en yeni eklenenler en üstte olacak şekilde gösterilir.
Her bilmece için isteğe bağlı “Metni düzelt” düğmesi, soru ve cevapları Türkçe harf kurallarına göre ilk harfi büyük, kalan harfleri küçük yapar.

## 7. API uçları

| Method | Path | İşlem |
| --- | --- | --- |
| GET | `/api/questions` | Doğru cevapları açıklamadan oyun sorularını listeler. |
| POST | `/api/sessions` | Oyuncu adı/isteğe bağlı ülke alır; rastgele sıralı yeni oyun oturumu oluşturur. |
| GET | `/api/sessions?id=...` | Oturumu sabit soru sırası ve verilen cevaplarla geri yükler. |
| POST | `/api/answers` | Oturum cevabını kaydeder; aynı soru için tekrar gönderim istatistiği çoğaltmaz. |
| GET | `/api/leaderboard` | İlk 10 kullanıcıyı toplam doğru cevap sayısına göre listeler. |
| GET | `/api/admin/session` | Admin yapılandırması ve oturum durumunu döndürür. |
| POST | `/api/admin/login` | Parolayı doğrular ve güvenli oturum cookie'si verir. |
| POST | `/api/admin/logout` | Admin oturumunu kapatır. |
| GET/PUT | `/api/admin/settings` | Oturum gerektirir; oyun başına soru sayısını gösterir/günceller. |
| GET | `/api/admin/questions` | Oturum gerektirir; soruları ve istatistikleri listeler. |
| POST | `/api/admin/questions` | Oturum gerektirir; yeni soru ekler. |
| DELETE | `/api/admin/questions?id=1` | Oturum gerektirir; belirtilen soruyu siler. |

`better-sqlite3` native bir modüldür. `main` dalına her push (merge dahil) GitHub Actions deployment'ını başlatır. Workflow sunucuda Node.js 22'yi kurar/yükseltir, yeni release'i derler, `bilgikupu.service` systemd servisini yeniden başlatır ve Nginx'i `127.0.0.1:3000` adresine proxy edecek şekilde günceller. SQLite veritabanı `/var/lib/bilgikupu/data` altında release'ler arasında korunur. Node.js sistem paketini 22'ye yükseltmek sunucudaki diğer Node.js uygulamalarını da etkileyebilir.

GitHub'da `contabo` environment'ına `ADMIN_PASSWORD` (en az 12 karakter) ve `ADMIN_SESSION_SECRET` (en az 32 karakter) secret'larını ekleyin. Workflow ayrıca `HOST`, `USERNAME`, `PORT` değişkenlerini ve SSH parolası için `PASSWORD` secret'ını kullanır. SSH kullanıcısı root olmalı veya parola sormadan `sudo` kullanabilmelidir.
