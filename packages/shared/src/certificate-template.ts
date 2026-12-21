/**
 * The academy's certificate, used by the API (built-in default and seed) and as the starting
 * HTML in the admin template editor. It is printed over the academy's certificate image (frame,
 * logo, title; no director's signature or stamp since 2026-12-17), passed in as
 * {{backgroundImageUrl}}; templates with no background of their own get that image.
 *
 * Placeholders: {{fullName}}, {{courseTitle}}, {{startDate}}, {{issueDate}} (alias {{issuedAt}}),
 * {{hours}}, {{certificateId}}, {{serialNumber}}, {{verifyUrl}}, {{qrCode}}, {{backgroundImageUrl}}.
 * Positions are mm on A4 landscape (297 × 210), measured from the original design.
 * Fonts: Times New Roman on Windows, Liberation Serif (same metrics) in the worker image.
 */
export const SINO_CERTIFICATE_HTML = `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 landscape; margin: 0; }
  html, body { margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', 'Liberation Serif', 'DejaVu Serif', serif; color: #111; }
  .page { position: relative; width: 297mm; height: 210mm; overflow: hidden;
    background: #fff url('{{backgroundImageUrl}}') 0 0 / 100% 100% no-repeat; }
  .abs { position: absolute; left: 30mm; right: 30mm; text-align: center; }
  .name { top: 68mm; font-size: 27pt; text-transform: uppercase; letter-spacing: 0.3pt;
    line-height: 1.15; }
  .course { top: 101mm; font-size: 19pt; font-weight: 700; line-height: 1.2; }
  .text { top: 117mm; left: 34mm; right: 34mm; font-size: 17pt; line-height: 1.3; }
  .number { position: absolute; left: 29mm; top: 186.5mm; font-size: 13pt; font-weight: 700; }
  .qr { position: absolute; left: 244mm; top: 164.5mm; width: 29mm; height: 29mm; }
</style>
</head>
<body>
  <div class="page">
    <div class="abs name">{{fullName}}</div>
    <div class="abs course">{{courseTitle}}</div>
    <div class="abs text">{{startDate}} dan {{issueDate}} gacha
      <b>Sino ta’lim va tibbiyot akademiyasida</b> {{hours}} soatga mo‘ljallangan malaka oshirish
      online-treningini muvaffaqiyatli tugatganligi haqida berilgan</div>
    <div class="number">SERTIFIKAT RAQAMI: {{certificateId}}</div>
    <img class="qr" src="{{qrCode}}" alt="" />
  </div>
</body>
</html>
`;
