# OnlineDars — Admin panel bo'yicha qo'llanma

Bu qo'llanma OnlineDars admin panelida ishlash tartibini tushuntiradi: kurs yaratish, darslar va
amaliyotlarni to'ldirish, imtihonni sozlash, talabalarga kursga kirish berish va natijalarni kuzatish.

---

## 1. Tizimga kirish

1. Sayt manziliga kiring va o'ng yuqoridagi **Kirish** tugmasini bosing (yoki `/login` sahifasini oching).
2. Email (yoki telefon raqam) va parolni kiriting, **Kirish** tugmasini bosing.
3. Admin panel manzili: `/admin`.

Test akkauntlari (faqat sinov uchun):

| Rol             | Login                   | Parol         |
| --------------- | ----------------------- | ------------- |
| Administrator   | `admin@onlinedars.uz`   | `Parol12345!` |
| Kontent menejer | `content@onlinedars.uz` | `Parol12345!` |

> Haqiqiy foydalanuvchilarga ochishdan oldin bu parollarni albatta o'zgartiring.

---

## 2. Rollar: kim nimani qila oladi

| Bo'lim                                              | Administrator | Kontent menejer |
| --------------------------------------------------- | :-----------: | :-------------: |
| Bosh sahifa                                         |      ✅       |       ✅        |
| Kurslar, modullar, darslar, amaliyotlar, savollar   |      ✅       |       ✅        |
| Imtihonlar                                          |      ✅       |       ✅        |
| Sertifikat shablonlari                              |      ✅       |       ✅        |
| Yo'nalishlar, O'qituvchilar, Savol-javob            |      ✅       |       ✅        |
| **Kirish so'rovlari**                               |      ✅       |       ❌        |
| **Talabalar** (kursga kirish berish / bekor qilish) |      ✅       |       ❌        |
| **Hisobotlar**                                      |      ✅       |       ❌        |
| **Sozlamalar**                                      |      ✅       |       ❌        |
| **Audit jurnali**                                   |      ✅       |       ❌        |

Kontent menejer faqat o'quv kontentini tayyorlaydi. Talabalarga kursga kirish berish faqat
**Administrator** qo'lida.

---

## 3. Bosh sahifa

**Bosh sahifa**da platformaning umumiy holati ko'rinadi:

- Talabalar soni, faol kurslar, tugatilgan darslar;
- Topshirilgan va muvaffaqiyatli imtihonlar, o'tish darajasi;
- Berilgan sertifikatlar;
- **Kutilayotgan so'rovlar** — javob kutayotgan kirish so'rovlari soni;
- **So'nggi imtihon natijalari** va **Tezkor havolalar** (masalan, **Yangi kurs**).

---

## 4. Kurs tuzilmasi — eng muhim qoida

Kurs quyidagi tartibda quriladi:

```
Kurs → Modul → Dars → Amaliyot → Savol
```

**Test ixtiyoriy.** Uni darsdan keyin, modul oxirida, ikkalasida ham qo'yish yoki umuman qo'ymaslik
mumkin. Test qo'yilsa, talaba davom etish uchun uni tugatishi kerak.

**Testdagi amaliyotlar va savollar sonini o'zingiz belgilaysiz.** Kamida bitta savol bo'lsa, testni
yoqish mumkin. Dars testsiz ham nashr qilinaveradi.

**Testda 3 ta urinish bor.** Talaba 3 marta o'ta olmasa, darsni (modul testida modulning majburiy
darslarini) qayta ko'radi va yana 3 ta urinish oladi.

**Darsni ko'rishning eng kam vaqti bor:** dars davomiyligining 75 foizi (30 daqiqalik dars uchun
23 daqiqa). Shu vaqt o'tmaguncha dars ko'rilgan hisoblanmaydi va testi ochilmaydi. Vaqt dars sahifasi
ochiq turganda hisoblanadi. Davomiyligi kiritilmagan darsda eng kam vaqt yo'q.

**Kursni nashr qilish uchun bitta nashr qilingan dars yetarli.** Qoralama darslar talabalarga
ko'rinmaydi; ularni keyin istalgan vaqtda nashr qilasiz.

Tavsiya etilgan ish tartibi:

1. Kerak bo'lsa avval **Yo'nalish** va **O'qituvchi** qo'shing (5-bo'lim).
2. Kurs yarating (6-bo'lim).
3. Modullar va darslarni qo'shing (7-bo'lim).
4. Darslarga material, kerak bo'lsa dars yoki modulga test qo'shing (8–9-bo'limlar).
5. Tayyor darslarda **Nashr qilingan** belgisini qo'ying.
6. Yakuniy imtihonni sozlang (10-bo'lim).
7. Kursni nashr qiling.
8. Talabalarga kursga kirish bering (12–13-bo'limlar).

---

## 5. Yo'nalishlar, O'qituvchilar, Savol-javob

Bu bo'limlar ochiq saytda (katalog, o'qituvchilar sahifasi, FAQ) ko'rinadigan ma'lumotlarni boshqaradi.

- **Yo'nalishlar** → **Yangi yo'nalish**: Nomi, URL nomi (slug), Tavsif, Belgi, Tartib raqami, Faol.
- **O'qituvchilar** → **Yangi o'qituvchi**: F.I.Sh., URL nomi, Lavozimi, Biografiya, Rasm,
  Tartib raqami, Faol.
- **Savol-javob** → **Yangi savol**: Savol, Javob, Tartib raqami, Faol.

**Tartib raqami** saytdagi ko'rinish tartibini belgilaydi (kichik raqam — yuqorida).
**Faol** belgisi olib tashlansa, yozuv saytda ko'rinmaydi, lekin o'chirilmaydi.

**URL nomi (slug)** — faqat kichik lotin harflari, raqamlar va chiziqcha. Masalan: `python-asoslari`.

---

## 6. Kurs yaratish

1. **Kurslar** → **Yangi kurs**.
2. Maydonlarni to'ldiring:
   - **Nomi**, **URL nomi (slug)**;
   - **Qisqa tavsif** (katalog kartochkasida) va **To'liq tavsif** (kurs sahifasida);
   - **Kurs maqsadlari** — har bir qatorga bitta maqsad;
   - **Muqova rasmi**, **Daraja** (Boshlang'ich / O'rta / Yuqori);
   - **Yo'nalish**, **O'qituvchilar**;
   - **Tanishtiruv videosi** — kompyuterdan video fayl (MP4/WebM) yoki YouTube, Vimeo havolasi; kurs sahifasida hamma uchun ko'rinadi;
   - **Sertifikat shabloni** (bo'sh qoldirilsa — Standart shablon);
   - **Darslarni ketma-ket ochish** — yoqilsa, talaba keyingi darsni faqat oldingisini tugatgandan
     keyin ocha oladi.
3. Saqlang. Yangi kurs **Qoralama** holatida bo'ladi va saytda ko'rinmaydi.

Kurs sahifasida uchta yorliq bor: **Asosiy**, **Dastur (modullar va darslar)**, **Yakuniy imtihon**.

> Kurslarning narxi yo'q. Talabalar kursni sotib olmaydi va o'zi yozila olmaydi — kirishni faqat
> Administrator beradi.

---

## 7. Modullar va darslar

1. Kurs ichida **Dastur (modullar va darslar)** yorlig'ini oching.
2. Sahifa pastidagi maydonga modul nomini yozib **Enter** bosing. Maydon bo'shaydi — keyingi modulni yozavering. Tavsif qo'shish uchun modul yonidagi qalamcha belgisini bosing.
3. Modul ichiga dars qo'shishning ikki yo'li bor:
   - **Nom yozish:** dars nomini yozib **Enter** bosing;
   - **Fayl tashlash:** bir yoki bir nechta faylni modul ustiga tashlang yoki **Fayllarni yuklash** tugmasini bosing. Video (MP4/WebM, 2 GB gacha), PDF, PowerPoint, Word, Excel, ZIP, TXT, CSV (50 MB gacha) va rasmlar (5 MB gacha) mos keladi. Har bir fayl alohida dars bo'ladi, dars nomi fayl nomidan olinadi. Yuklash tugaguncha brauzer oynasini yopmang.
   - Yangi dars qoralama bo'lib qo'shiladi. Nomini qalamcha belgisi bilan o'zgartiring. Majburiy dars, bepul ko'rish va davomiylik dars sahifasida sozlanadi.
4. Tartibni o'zgartirish uchun modul va darslarni sichqoncha bilan suring yoki ↑ / ↓ tugmalarini bosing. Darsni boshqa modulga surib o'tkazish ham mumkin (telefonda — **Ko'chirish…** ro'yxati). Materiallar va amaliyotlar dars bilan birga ko'chadi.
5. **Nashr qilish:** dars qatoridagi **Nashr qilingan** belgisini qo'ying — dars sahifasiga kirish shart emas. Modul qatoridagi shu belgi (`Nashr qilingan: 2/5`) moduldagi barcha darslarni birdan nashr qiladi yoki nashrdan oladi.
6. **Test:** dars qatoridagi yoki modul oxiridagi **Test qo'shish** tugmasi test sahifasini ochadi (8-bo'lim). Test to'liq bo'lgach, uni shu qatordagi **Test** belgisi bilan yoqasiz yoki o'chirasiz.
7. Dars nomini bossangiz, dars tahrirlash sahifasi ochiladi.

**Nashr qilingan kursga dars qo'shish** ham mumkin: yangi dars qoralama bo'lib turadi va **Nashr
qilingan** belgisi qo'yilishi bilan kursdagi talabalarga ko'rinadi. Talaba avval ko'rgan yoki
tugatgan darslar qayta yopilmaydi, olingan sertifikatlar o'z kuchida qoladi. Hali imtihon
topshirmagan talaba esa yangi majburiy darsni ham tugatishi kerak.

> Modul o'chirilsa, undagi barcha darslar ham o'chadi.

### Dars materiallari

Dars sahifasida **Material qo'shish** tugmasi orqali qo'shiladi:

| Turi  | Nima kiritiladi                                                       |
| ----- | --------------------------------------------------------------------- |
| Matn  | Formatlangan matn                                                     |
| Rasm  | Rasm fayli                                                            |
| Fayl  | Yuklab olinadigan fayl (PDF va boshqalar)                             |
| Video | Video fayl (yopiq) **yoki** YouTube, Vimeo, to'g'ridan-to'g'ri havola |

**Yopiq video yuklash.** Material turi **Video** → **Fayl yuklash** → **Videoni tanlash**. MP4 yoki
WebM, 2 GB gacha; yuklanish foizi ko'rinib turadi. Yuklangach **Saqlash** bosing.

- Video ochiq havolasiz saqlanadi. Uni faqat shu darsga kirish huquqi bor talabalar ko'radi
  (kursga yozilgan, kirish bekor qilinmagan, dars ochiq). Administrator va kontent menejer har
  qanday videoni tekshirish uchun ko'ra oladi.
- Talaba video manzilini nusxalab boshqaga yuborsa, u ochilmaydi: har bir so'rovda tizim kim
  ko'rayotganini tekshiradi.
- Talabaning kirishi bekor qilinsa yoki hisobi bloklansa, video 15 soniya ichida to'xtaydi.
- **Bepul ko'rish** belgilangan darsning videosi hamma uchun ochiq.
- **Sifat va tezlik.** Talaba video sifatini (360p, 480p, 720p, 1080p) va tezligini (0.5× dan 2×
  gacha) o'zi tanlaydi. Yuklangan fayl sifatidan yuqori sifat bo'lmaydi. Kichik sifatlar yuklashdan
  keyin fonda tayyorlanadi; uzun videoda bu ancha vaqt oladi, ungacha video asl sifatda ko'rinadi.
  Ilgari yuklangan videolar uchun ular video birinchi marta ochilganda tayyorlana boshlaydi.
- Video tezroq ko'rilsa, darsning eng kam vaqti ham tezroq to'ladi: 2× tezlikda 23 daqiqa o'rniga 11,5
  daqiqa yetadi. YouTube va Vimeo videolarida tezlik hisobga olinmaydi.
- YouTube va Vimeo videolarida shu saytlarning o'z sozlamalari ishlaydi.
- Ekrandan yozib olishni hech bir tizim to'liq to'xtata olmaydi.

---

## 8. Testlar (amaliyotlar)

1. **Dastur** yorlig'ida dars yoki modul yonidagi **Test qo'shish**ni, ochilgan sahifada **Test yaratish**ni bosing — bitta bo'sh amaliyot paydo bo'ladi (o'tish bali 70%).
2. Har bir amaliyotni sozlang: Amaliyot nomi, Tavsif, **Majburiy amaliyot**, **O'tish bali (%)**.
   - O'tish bali `0` bo'lsa, har qanday topshirish hisoblanadi va urinishlar cheklanmaydi.
3. **Savollarni tahrirlash** orqali kerakli sonda savol kiriting.
4. Savollarni bo'lib bermoqchi bo'lsangiz, **Amaliyot qo'shish** bilan yana amaliyot qo'shing. Savolsiz amaliyot talabalarga ko'rinmaydi.

5. Kamida bitta savol bo'lgach, **Talabalar uchun yoqilgan** belgisini qo'ying.

- **Dars testi:** talaba darsni yakunlash uchun materialni ko'rib, testdan o'tadi. Test bo'lmasa, dars material ko'rilishi bilan tugaydi.
- **Modul yakunidagi test:** moduldagi majburiy darslardan keyin ochiladi. Darslar ketma-ket ochiladigan kursda keyingi modul shu testdan keyin ochiladi.
- Testni o'chirib qo'ysangiz, savollar saqlanib qoladi, lekin talabalarga ko'rinmaydi.
- **3 ta urinish** har bir majburiy amaliyot uchun alohida hisoblanadi. O'tilgan amaliyot o'tilgan bo'lib qoladi.
- To'g'ri javoblar va izohlar talabaga testdan o'tganda yoki urinishlar tugaganda ko'rinadi.
- Yoqilgan testda birorta ham savol qolmasa, u avtomatik o'chadi.

---

## 9. Savollar

**Savol qo'shish** → **Savol turi**ni tanlang:

| Tur                        | Qanday to'ldiriladi                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Variantli savol**        | Variantlarni kiriting, to'g'risini belgilang. Bir nechta to'g'ri javob bo'lsa — **Bir nechta to'g'ri javob**ni yoqing.                     |
| **To'g'ri / Noto'g'ri**    | To'g'ri javobni tanlang.                                                                                                                   |
| **Moslashtirish**          | Chap va o'ng tomon juftliklarini kiriting (**Juftlik qo'shish**). Talabaga o'ng tomon aralashtirib ko'rsatiladi.                           |
| **Bo'sh joyni to'ldirish** | Savol matnida bo'sh joylarni `{{0}}`, `{{1}}` … deb belgilang. Har bir bo'sh joy uchun bir yoki bir nechta qabul qilinadigan javob yozing. |
| **Rasmli savol**           | Savol rasmi majburiy, keyin variantlar va to'g'ri javob.                                                                                   |

Har bir savolda yana:

- **Ball** — savol bahosi;
- **Izoh** — talaba javob bergandan keyin ko'rsatiladi.

Misol (Bo'sh joyni to'ldirish): `O'zbekiston poytaxti — {{0}}.` → `{{0}}` uchun javob: `Toshkent`.

> To'g'ri javoblar talabaga savolni topshirgunga qadar hech qachon yuborilmaydi; baholash serverda.

### Darsni nashr qilish

**Dastur** yorlig'ida dars yonidagi **Nashr qilingan** belgisini qo'ying (yoki dars sahifasida shu
belgidan foydalaning). Darsni yashirish uchun belgini olib tashlang. Test shart emas.

---

## 10. Yakuniy imtihon

1. **Imtihonlar** bo'limida kursni tanlab **Sozlash**ni bosing (yoki kursning **Yakuniy imtihon**
   yorlig'i).
2. Sozlamalar:
   - **Imtihon nomi**;
   - **Savollar soni (har bir urinishda)**;
   - **Vaqt chegarasi (daqiqa)**;
   - **O'tish bali (%)**;
   - **Urinishlar soni** — bo'sh qoldirilsa, cheklanmagan;
   - **Savollarni aralashtirish**;
   - **Imtihon faol**.
3. Saqlagandan keyin pastda **Imtihon savollar bazasi** paydo bo'ladi. Bu yerga imtihon savollarini
   qo'shing (turlari 9-bo'limdagidek).
4. Bazadagi savollar soni **urinishdagi savollar sonidan kam bo'lmasligi** kerak, aks holda
   ogohlantirish chiqadi.
5. **Savollarni aralashtirish** yoqilgan bo'lsa, har bir urinishda bazadan tasodifiy savollar
   tasodifiy tartibda tanlanadi. O'chirilgan bo'lsa, bazadagi birinchi savollar shu tartibda beriladi.

Imtihon talabaga barcha **majburiy** darslar va modul testlari tugagandan keyin ochiladi. Baholash avtomatik.
Imtihondan o'tgan talabaga **PDF sertifikat avtomatik beriladi**.

---

## 11. Sertifikat shablonlari

1. **Sertifikat shablonlari** → **Yangi shablon** → **Shablon nomi**ni yozing.
2. **PDF asosida** turida **PDF yuklash**ni bosing va tayyor sertifikatni tanlang. Namuna matnlari
   («Ism Familiya», «Kurs nomi», «01.01.2026») o'z joyida **turaversin**: platforma ularni topadi.
   PDF 20 MB gacha bo'lsin; faqat birinchi sahifasi olinadi.
3. Platforma mos matnni topsa, maydon yonida «Topildi: …» deb taklif qiladi. To'g'ri bo'lsa, **Ha, shu
   yerga**ni bosing. Siz tasdiqlamaguningizcha hech narsa almashtirilmaydi.
4. Taklif bo'lmasa yoki noto'g'ri bo'lsa: **Sertifikatdan tanlash** → sertifikatdagi matnni bosing.
   Namuna matni yo'qoladi va o'rniga maydon o'sha o'lcham, rang va tekislanish bilan, eng yaqin
   shriftda chiqadi.
   - Matnning bir qismi kerak bo'lsa yoki matn bo'laklarga bo'lingan bo'lsa — **Alohida so'zlar**.
   - Matn yo'q joyga, masalan QR kodga — **Joyni belgilash**: joyni sichqoncha yoki barmoq bilan chizing.
5. Kerak bo'lmagan maydonni belgisini olib o'chiring: eski matn joyiga qaytadi. Talaba ismi, sertifikat
   raqami va QR kod majburiy, ularni o'chirib bo'lmaydi.
6. **O'z matningizni qo'shish** — barcha sertifikatlarda bir xil chiqadigan matn, masalan direktor ismi
   yoki shahar. Bir nechta qo'shish mumkin.
7. **Ko'rinishi** bo'limida o'lcham, shrift, rang, tekislanish va qalinlik o'zgartiriladi. Maydonni
   surish yoki burchagidan tortib kattalashtirish mumkin. Klaviaturada strelkalar suradi, Alt + strelka
   o'lchamini o'zgartiradi.
8. **Uzun matn bilan tekshirish**ni belgilang: juda uzun ism va kurs nomi qanday sig'ishi ko'rinadi.
   Matn avval ikkinchi qatorga o'tadi, keyin kichrayadi, lekin maydonidan chiqmaydi. Juda kichrayib
   ketsa, ogohlantirish chiqadi — maydonni kattalashtiring.
9. **Qaysi kurslar uchun** ro'yxatida shu sertifikatni beradigan kurslarni belgilang. Belgilanmagan
   kurslar **Standart shablon**dan foydalanadi. Kursning o'zida (6-bo'lim) ham shablon tanlash mumkin.
10. **Saqlash**ni bosing. Majburiy maydon joylashmagan bo'lsa, shablon saqlanmaydi va qaysi biri
    qolgani ko'rsatiladi. Berib bo'lingan sertifikatlar o'zgarmaydi.

**Namuna** maydoniga yozilgan ism yoki kurs faqat shu sahifada ko'rinadi, haqiqiy sertifikatga chiqmaydi.

**Matnni bosib bo'lmasa**, fayl skaner qilingan yoki matni shaklga (rasmga) aylantirilgan. Maydonlar
joyini o'zingiz belgilang. Bunda eski namuna matni rasmda qoladi, shuning uchun ism, kurs va raqam joyi
bo'sh faylni yuklang yoki dizaynerdan matni saqlangan PDF so'rang. JPG va PNG ham shunday ishlaydi.

**Shriftlar.** «Great Vibes», «Marck Script» va «Playfair Display» shriftlarida қ, ғ, ҳ harflari yo'q.
Ismlar o'zbek kirillida yozilsa, boshqa shrift tanlang.

**Sertifikat raqami va QR kodni platforma o'zi qo'yadi.** Ular har bir sertifikatda boshqacha va hech
qachon takrorlanmaydi. QR kod shu sertifikatni tekshirish sahifasini ochadi. Shablonda ularning faqat
joyi va ko'rinishi tanlanadi; ko'rinib turgani — namuna.

### HTML shablon (mutaxassislar uchun)

**HTML (mutaxassislar uchun)** turida **HTML shablon** va **Fon rasmi** kiritiladi. HTML ichida quyidagi
o'zgaruvchilardan foydalaning (ustiga bosib nusxa olish mumkin):

| O'zgaruvchi              | Ma'nosi                              |
| ------------------------ | ------------------------------------ |
| `{{fullName}}`           | Talabaning F.I.Sh.                   |
| `{{courseTitle}}`        | Kurs nomi                            |
| `{{issueDate}}`          | Berilgan sana                        |
| `{{certificateId}}`      | Sertifikatning noyob ID raqami       |
| `{{verifyUrl}}`          | Tekshirish havolasi (`/verify/{ID}`) |
| `{{backgroundImageUrl}}` | Fon rasmi manzili                    |

O'ngdagi **Jonli ko'rinish**da natijani darhol ko'rasiz. Majburiy o'zgaruvchi tushib qolsa,
ogohlantirish chiqadi.

Har qanday odam sertifikat haqiqiyligini saytdagi `/verify/{sertifikat ID}` sahifasida tekshira oladi.

---

## 12. Kursni nashr qilish

Kurs sahifasidagi **Kurs holati** blokida:

| Tugma                    | Natija                                                     |
| ------------------------ | ---------------------------------------------------------- |
| **Nashr qilish**         | Kurs katalogda ko'rinadi, talabalar kirish so'rashi mumkin |
| **Yashirish**            | Kurs katalogdan yashiriladi                                |
| **Arxivlash**            | Kurs arxivga o'tadi                                        |
| **Qoralamaga qaytarish** | Kurs yana tahrirlash holatiga qaytadi                      |

Nashr qilish uchun kamida bitta dars nashr qilingan bo'lishi kerak.

---

## 13. Kirish so'rovlari (faqat Administrator)

Talaba kurs sahifasida kursga kirish so'raydi. So'rovlar **Kirish so'rovlari** bo'limiga tushadi.

1. Ro'yxatni holat (**Kutilmoqda**, **Tasdiqlangan**, **Rad etilgan**, **Kirish bekor qilingan**),
   kurs yoki talaba bo'yicha filtrlang.
2. **Tasdiqlash** — kurs darhol talaba kabinetida ochiladi.
3. **Rad etish** — **Sabab** yozish majburiy (kamida 3 ta belgi). Sababni talaba ko'radi.
   Masalan: "Guruh to'lgan, keyingi oqimda qayta so'rang".

Har bir qaror haqida talabaga bildirishnoma boradi va qaror **Audit jurnali**ga yoziladi.

---

### Murojaatlar (faqat Administrator)

Talabalar kabinetning yuqori panelidagi **Muammo haqida xabar berish** tugmasi orqali xato, dars
yoki savoldagi kamchilik, kursga kirish yoki parol bo'yicha murojaat yuboradi. Kirish sahifasidagi
**Kira olmayapsizmi? Administratorga yozing** havolasi orqali tizimga kira olmagan odam ham login va
telefon / Telegram yozib parol so'rashi mumkin. Yangi murojaatlar soni menyudagi **Murojaatlar**
yonida ko'rinadi.

1. Ro'yxat odatda faol murojaatlarni (**Yangi** va **Ko'rib chiqilmoqda**) ko'rsatadi; holat, tur,
   muhimlik, mas'ul yoki qidiruv (№, mavzu, talaba, login) bo'yicha filtrlang.
2. Murojaatni oching: talaba yozgan bosqichlar, kutilgan va aslida bo'lgan natija, ekran rasmlari,
   **Texnik ma'lumot** (sahifa, brauzer, ekran, kurs / dars) ko'rinadi.
3. **Javob yozish** — talabaga bildirishnoma boradi, yangi murojaat **Ko'rib chiqilmoqda**ga o'tadi
   va sizga biriktiriladi.
4. O'ng tomonda holat (**Hal qilindi**, **Yopilgan**), muhimlik va mas'ulni o'zgartiring. Holat
   o'zgarishi **Audit jurnali**ga yoziladi. **Hal qilindi** murojaatga talaba javob yozsa, u qayta
   ochiladi; **Yopilgan**ga javob yozib bo'lmaydi.
5. Parol so'rovida shu loginga mos hisob ko'rsatiladi: **Yangi parol berish** tugmasini bosing va
   yangi parolni ko'rsatilgan aloqa orqali yuboring. Mos hisob bo'lmasa, loginni odam bilan
   aniqlang.

---

## 14. Talabalar (faqat Administrator)

> Saytda ro'yxatdan o'tish **yo'q**. Hisobni faqat Administrator ochadi; hisobi yo'q odam tizimga
> kira olmaydi.

**Yangi talaba qo'shish:** **Talabalar** → **Talaba qo'shish** → **Login** va **Boshlang'ich parol**
(kamida 8 ta belgi) — faqat shu ikkalasi majburiy. F.I.Sh., email, telefon va **Kirish beriladigan
kurslar** ixtiyoriy → **Talabani yaratish**. Login va parolni talabaga o'zingiz bering. Ism
kiritilmagan bo'lsa, talaba birinchi kirganda profil sahifasiga o'tadi va ismi (sertifikatga
yoziladi) hamda telefon raqamini o'zi kiritadi; ismsiz imtihon boshlab bo'lmaydi. Hisob yaratilgani
va har bir berilgan kurs **Audit jurnali**ga yoziladi (parol yozilmaydi).

**Parolni tiklash:** talaba parolini unutsa, talaba sahifasida **Parolni tiklash** → yangi parol →
**Parolni o'rnatish**. Talaba barcha qurilmalardan chiqariladi; yangi parolni unga bering. Bu ham
**Audit jurnali**ga yoziladi.

**O'z profilingiz:** yuqori o'ng burchakdagi profil menyusi → **Profil**: ism, email, telefon va
**Parolni o'zgartirish**. Birinchi kirishdan keyin parolni albatta o'zgartiring.

1. **Talabalar** bo'limida ism, telefon yoki email bo'yicha qidiring.
2. Talabani ochsangiz: profil, **Kurslarga kirish**, **O'zlashtirish**, **Natijalar**,
   **Sertifikatlar** ko'rinadi.
3. **Kursga kirish berish** — **Kursni tanlang** → tasdiqlang. So'rovsiz to'g'ridan-to'g'ri kirish
   beriladi.
4. **Kirishni bekor qilish** — talaba kursga kira olmay qoladi (tasdiqlash so'raladi).

Kirish manbai ko'rsatiladi: **Administrator** (qo'lda berilgan) yoki **So'rov orqali**.

---

## 15. Hisobotlar (faqat Administrator)

- **Kurslar bo'yicha** — yozilganlar, tugatganlar, tugatish darajasi;
- **Imtihonlar bo'yicha** — urinishlar, o'tganlar, o'rtacha ball;
- **Faollik** — kunlar bo'yicha yangi talabalar, kursga yozilishlar, tugatilgan darslar,
  amaliyot va imtihon urinishlari.

---

## 16. Sozlamalar (faqat Administrator)

- **Platforma nomi**;
- **Qo'llab-quvvatlash telefoni**, **emaili**, **Telegram havolasi**;
- **Sertifikatni tekshirish manzili** — sertifikatdagi tekshirish havolasining asosiy URL manzili
  (masalan, `https://onlinedars.uz`);
- **Texnik ishlar rejimi** — sayt vaqtincha texnik ishlar olib borilayotganini bildiradi;
- **Boshqa sozlamalar** — qo'shimcha sozlamalar JSON ko'rinishida (faqat nima qilayotganingizni
  bilsangiz o'zgartiring).

---

## 17. Audit jurnali (faqat Administrator)

Tizimdagi muhim amallar yoziladi: kim (**Kim**), qachon (**Vaqt**), nima qildi (**Amal**),
qaysi obyektda (**Obyekt**), sabab va IP manzil. Har bir yozuvda o'zgarishdan **Oldin** va
**Keyin**gi qiymatlar ko'rinadi.

Ro'yxatni **Amal bo'yicha** va **Obyekt turi bo'yicha** filtrlash mumkin. Masalan, kursga kirish
berish, bekor qilish, so'rovni tasdiqlash va rad etish shu yerda ko'rinadi.

---

## 18. Tez-tez uchraydigan holatlar

| Muammo                                            | Sabab va yechim                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Nashr qilish** tugmasi ishlamaydi               | Kursda nashr qilingan dars yo'q. Kamida bitta darsni nashr qiling.                         |
| Testni yoqib bo'lmaydi                            | Testda savol yo'q. Kamida bitta savol qo'shing.                                            |
| Talabada test yopiq                               | Dars hali yetarlicha ko'rilmagan yoki 3 ta urinish tugagan: darsni (qayta) ko'rishi kerak. |
| Talaba kursni ko'rmayapti                         | Kurs nashr qilinmagan yoki talabaga kirish berilmagan.                                     |
| Talabada imtihon ochilmayapti                     | Barcha majburiy darslar tugallanmagan, yoki imtihon **faol** emas.                         |
| Imtihonda ogohlantirish chiqyapti                 | Bazadagi savollar urinishdagi savollar sonidan kam — savol qo'shing.                       |
| Kontent menejer "Talabalar" bo'limini ko'rmayapti | Bu to'g'ri: bu bo'lim faqat Administrator uchun.                                           |
