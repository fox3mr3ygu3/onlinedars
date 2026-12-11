# OnlineDars — video xizmatlari va server: faktlar

Bu hujjat qaror qabul qilish uchun faktlarni jamlaydi. Unda tavsiya yo'q.
Narxlar xizmatlarning rasmiy saytlaridan olingan (2026-yil noyabr), soliqsiz. Bu taklif (oferta) emas.

---

## 1. Hozirgi holat

- Darslardagi videolar YouTube/Vimeo havolalari orqali ko'rsatiladi.
- Yopiq (unlisted) YouTube havolasini bilgan har kim videoni ko'ra oladi.
- Platforma trafigining taxminan 95% i video.

---

## 2. Uchta video xizmati: narxlar

|                        | Cloudflare Stream           | Bunny Stream                           | Gcore Video Streaming        |
| ---------------------- | --------------------------- | -------------------------------------- | ---------------------------- |
| Hisoblash usuli        | daqiqa bo'yicha             | GB bo'yicha                            | daqiqa bo'yicha              |
| Saqlash                | $5 / 1 000 daqiqa / oy      | ~$0.01 / GB / oy                       | ~$0.00225 / daqiqa / oy      |
| Ko'rsatish (yetkazish) | $1 / 1 000 ko'rilgan daqiqa | Osiyo: $0.03 / GB, Yevropa: $0.01 / GB | ~$0.00088 / ko'rilgan daqiqa |
| Kodlash (encoding)     | narxga kiritilgan           | bepul (standart)                       | Full HD gacha bepul          |
| Sinov muddati          | ma'lumot olinmagan          | 14 kun                                 | 14 kun                       |

### Hisob-kitob misoli (oyiga)

**Faraz:**

- video kutubxona: 150 soat (9 000 daqiqa);
- har bir faol talaba oyiga 8 soat (480 daqiqa) video ko'radi;
- Bunny uchun: o'rtacha 1 daqiqa video ≈ 12 MB, Osiyo narxi ($0.03/GB).

| Faol talabalar | Ko'rilgan daqiqalar | Cloudflare Stream | Bunny Stream | Gcore   |
| -------------- | ------------------- | ----------------- | ------------ | ------- |
| 500            | 240 000             | ~$285             | ~$90         | ~$230   |
| 2 000          | 960 000             | ~$1 005           | ~$350        | ~$865   |
| 10 000         | 4 800 000           | ~$4 845           | ~$1 730      | ~$4 245 |

**Hisob-kitobga ta'sir qiladigan narsalar:**

- **Bunny** GB bo'yicha hisoblaydi. Talabalar yuqori sifatda ko'rsa narx oshadi, past sifatda ko'rsa
  kamayadi. O'zbekiston uchun qaysi hudud narxi qo'llanishini Bunny bilan tasdiqlash kerak.
  Yevropa narxi qo'llansa, summa taxminan 3 baravar kam bo'ladi.
- **Cloudflare** va **Gcore** daqiqa bo'yicha hisoblaydi: sifatdan qat'i nazar narx bir xil.
- **Gcore** saytining turli sahifalarida narxlar biroz farq qiladi. Yirik mijozlar uchun GB bo'yicha
  hisoblash varianti ham bor (sotuv bo'limi orqali).
- Haqiqiy narx talabalar qancha video ko'rishiga bog'liq. Faraz o'zgarsa, summa ham mutanosib o'zgaradi.

---

## 3. Uchta video xizmati: imkoniyatlar

|                                    | Cloudflare Stream  | Bunny Stream                                 | Gcore Video Streaming           |
| ---------------------------------- | ------------------ | -------------------------------------------- | ------------------------------- |
| Toshkentda server (PoP)            | tasdiqlanmagan     | tasdiqlanmagan                               | **bor** (2019-yildan)           |
| Tarmoq hajmi                       | 300+ shahar        | ~119 nuqta (standart tarmoq)                 | ma'lumot olinmagan              |
| Eskiradigan (imzolangan) havolalar | bor                | bor                                          | sotuv bo'limidan aniqlash kerak |
| To'liq DRM (Widevine, FairPlay)    | yo'q               | qo'shimcha: $99/oy + litsenziya uchun to'lov | sotuv bo'limidan aniqlash kerak |
| Jonli efir                         | bor                | yo'q                                         | bor                             |
| Oylik minimal to'lov               | ma'lumot olinmagan | $1                                           | ma'lumot olinmagan              |

**Barcha xizmatlar uchun:**

- Videoni ekrandan yozib olishni hech biri to'xtata olmaydi. Ular havolani tarqatishni cheklaydi.
- Dars videolari shaxsiy ma'lumot hisoblanmaydi, shuning uchun chet el xizmatida saqlanishi mumkin.
  Buni yurist tasdiqlashi kerak.
- O'zbekiston mobil tarmoqlarida (Beeline, Ucell, Uzmobile) tezlik sinovdan o'tkazilmagan.

---

## 4. Server talablari

Video tashqi xizmatda saqlanadi, server faqat sayt, API va ma'lumotlar bazasini ishlatadi.
Talabalarning shaxsiy ma'lumotlari saqlangani uchun server O'zbekistondagi data-markazda bo'lishi
talab qilinadi (yurist tasdiqlashi kerak).

|                       | ~2 000 gacha faol talaba | 2 000–10 000 faol talaba |
| --------------------- | ------------------------ | ------------------------ |
| Protsessor            | 4 vCPU                   | 8 vCPU                   |
| Operativ xotira (RAM) | 8 GB                     | 16 GB                    |
| Disk                  | 80–160 GB NVMe SSD       | 160–320 GB NVMe SSD      |
| Internet              | 100 Mbit/s+, oyiga ~1 TB | 1 Gbit/s, oyiga ~2–3 TB  |

- **Sinov (staging) serveri:** 2 vCPU, 4 GB RAM, 40–80 GB SSD.
- **10 000 dan ortiq talaba:** ma'lumotlar bazasi alohida serverga chiqariladi.
- **Dasturiy ta'minot:** Ubuntu Server 24.04 LTS, Docker.
- **Provayderdan kerak:** kunlik zaxira nusxa (kamida 7 kun), statik IP, TAS-IX ulanishi.

### RAM qanday hisoblangan

RAM ro'yxatdan o'tganlar soniga emas, **bir vaqtda ishlayotganlar** soniga bog'liq
(odatda faol talabalarning 5–10% i). Eng og'ir payt — ko'p talaba bir vaqtda imtihon topshirishi.

| Qism                                        | RAM         |
| ------------------------------------------- | ----------- |
| Ma'lumotlar bazasi (PostgreSQL)             | 2–4 GB      |
| Sayt (Next.js)                              | 0.3–0.5 GB  |
| API (NestJS)                                | 0.2–0.4 GB  |
| Sertifikat PDF yaratuvchi                   | 0.5–1 GB    |
| Redis, fayl ombori, HTTPS, operatsion tizim | ~1.5 GB     |
| **Jami**                                    | **~6–8 GB** |

### Disk o'sishi

- Ma'lumotlar bazasi: har bir talabaga ~1–3 MB.
- Sertifikatlar: har bir PDF ~0.3 MB.
- Zaxira nusxalar uchun bazadan ~2 baravar ko'p bo'sh joy.

### Video o'z serverimizda bo'lsa

2 000 talaba uchun oyiga ~11 TB trafik va eng og'ir paytda ~400 Mbit/s tezlik kerak bo'ladi.

---

## 5. Noaniq qolgan masalalar

1. Bunny O'zbekistonga qaysi hudud narxini qo'llaydi.
2. Gcore'ning hozirgi aniq narxi, havolani himoyalash va DRM imkoniyatlari.
3. Cloudflare va Bunny'ning Toshkentda serveri bor-yo'qligi.
4. Uch xizmatning O'zbekiston mobil tarmoqlaridagi tezligi.
5. O'zbekistondagi server provayderlarining narxi.
6. Haqiqiy yuklama: ishga tushirishdan oldin yuklama testi (k6) o'tkazilishi kerak.

---

## Manbalar

- [Cloudflare Stream — narxlar](https://developers.cloudflare.com/stream/pricing)
- [Cloudflare — tariflar](https://www.cloudflare.com/en-in/rates/)
- [Bunny Stream — narxlar (hujjatlar)](https://docs.bunny.net/stream/pricing)
- [Bunny CDN — hududlar bo'yicha narxlar](https://docs.bunny.net/cdn/pricing)
- [Bunny DRM narxi (Kinescope taqqoslash sahifasi)](https://kinescope.com/kinescope-vs-bunny)
- [Gcore Streaming — narxlar](https://gcore.com/pricing/streaming-platform)
- [Gcore Streaming — tariflar (hujjatlar)](https://gcore.com/docs/streaming/billing/overview-of-tariffs)
- [Gcore — Toshkentdagi CDN nuqtasi](https://gcore.com/blog/excellent-cdn-performance-in-uzbekistan/)
- [Cloudflare — tarmoq xaritasi](https://www.cloudflare.com/network-map/)
