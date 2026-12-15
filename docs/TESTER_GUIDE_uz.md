# SINO TA'LIM VA TIBBIYOT AKADEMIYASI — tester uchun qisqa qo'llanma

**Sayt manzili:** https://pills-tab-des-defensive.trycloudflare.com
(Manzil vaqtinchalik. Ochilmasa, dasturchidan yangi havolani so'rang.)

## Kirish ma'lumotlari

| Rol             | Login     | Parol         |
| --------------- | --------- | ------------- |
| Administrator   | `admin`   | `Parol12345!` |
| Kontent menejer | `content` | `Parol12345!` |
| Talaba          | `student` | `Parol12345!` |

Ro'yxatdan o'tish yo'q: akkauntlarni faqat administrator yaratadi.

---

## 1. Talaba tomoni (`student`)

1. **Kirish** tugmasini bosing, login va parolni kiriting. **Kabinet** ochiladi.
2. **Kurslar katalogi**: kursni oching. Ruxsat bo'lmasa, **Kirish so'rovi** yuboring.
3. **Kurslarim**: kursni oching va darsni tanlang.
4. Darsda: materialni ko'ring (matn, video), sahifadagi vaqt tugagach dars ko'rilgan hisoblanadi (dars davomiyligining 75 foizi). So'ng darsda test bo'lsa, uni yeching: **3 ta urinish** bor, o'ta olmasangiz darsni qayta ko'rasiz. Testi yo'q dars material ko'rilishi bilan tugaydi. Modul oxirida test bo'lsa, keyingi modul uni tugatgandan keyin ochiladi.
5. Barcha darslar tugagach, **Imtihon** ochiladi. Uni topshiring.
6. O'tsangiz, **Sertifikatlar** bo'limida sertifikat paydo bo'ladi. **PDF yuklab olish** ni bosing.
7. Sertifikatdagi QR kodni telefonda skanerlang: tekshirish sahifasi ochilishi kerak.
8. **Natijalar**, **Bildirishnomalar**, **Profil** bo'limlarini ko'rib chiqing.

**Tekshiring:**

- Keyingi dars oldingisi tugamaguncha yopiq turadimi?
- Javoblar yuborilgandan keyin to'g'ri yoki noto'g'ri ko'rsatiladimi?
- Til almashtirgich (UZ / RU / EN) ishlaydimi?
- Telefonda ham qulaymi?

---

## 2. Administrator tomoni (`admin`)

1. Kiring va **Boshqaruv paneli** ni oching.
2. **Talabalar**: yangi talaba yarating (login, parol, kurslar). So'ng o'sha login bilan boshqa brauzerda kirib ko'ring.
3. **Kirish so'rovlari**: talaba yuborgan so'rovni **tasdiqlang** yoki sabab yozib **rad eting**. Talaba natijani ko'rishi kerak.
4. **Kurslar**: kurs → modul → dars → amaliyot → savol qo'shing yoki tahrirlang.
   - Dars **Nashr qilingan** belgisini qo'yish bilan nashr qilinadi; test shart emas.
   - Testni dars yoki modulga qo'shish mumkin, savollar soni ixtiyoriy; birorta ham savol bo'lmasa u yoqilmasligi kerak.
   - Ba'zi darslari qoralama bo'lgan kurs ham nashr qilinishi, qoralamalar esa talabaga ko'rinmasligi kerak.
5. **Imtihonlar**: savollar soni, vaqt, o'tish bali sozlamalarini tekshiring.
6. **Sertifikat shablonlari**: namunani oching (preview).
7. **Hisobotlar**, **Sozlamalar**, **Audit jurnali**: harakatlar yozib borilayotganini tekshiring.

**Kontent menejer** (`content`) faqat kurs kontentini ko'radi. Talabalar, so'rovlar, hisobotlar unga yopiq bo'lishi kerak.

---

## Muammo topsangiz

Har bir muammo uchun quyidagilarni yozing:

- qaysi sahifa (havola);
- qaysi akkaunt bilan;
- nima qildingiz;
- nima kutgan edingiz va nima bo'ldi;
- skrinshot.

**Eslatma:** SMS orqali parolni tiklash yo'q. Parolni unutgan talaba kirish sahifasidagi «Kira olmayapsizmi? Administratorga yozing» orqali so'rov yuboradi, admin yangi parol beradi.
