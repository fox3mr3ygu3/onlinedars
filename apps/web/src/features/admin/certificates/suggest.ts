import type { CertificateFieldKey } from '@onlinedars/shared';
import type { TextPiece } from './pdf-pieces';

/** Sample texts designers leave on certificates, in English, Uzbek (both alphabets) and Russian. */
const NAME =
  /^(?:(?:the )?(?:student|full|recipient|participant|your|attendee|learner|first|last)(?:['’]s)?(?: (?:full|last|first))? ?name(?: here)?|name(?: (?:and )?surname| here| last ?name)?|john (?:doe|smith)|jane doe|(?:talaba(?:ning)?|tinglovchi(?:ning)?|o.?quvchi(?:ning)?|ishtirokchi(?:ning)?) (?:ismi?|f\.?i\.?[shoO]h?\.?)(?:[ ,-]+(?:va )?(?:familiya|sharif)\S*)?|ismi?(?:[ ,-]+(?:va )?(?:familiya|sharif)\S*)*|familiya\S*(?:[ ,-]+(?:va )?(?:ism|sharif|otasi)\S*)*|f\.? ?i\.? ?(?:sh|o)\.?|исм\S*(?:[ ,]+(?:ва )?(?:фамилия|шариф)\S*)*|ф\.? ?и\.? ?[ош]\.?(?: \S+)?|фамилия(?:[ ,]+(?:и )?(?:имя|исм|отчество|шариф)\S*)*|имя(?:[ ,]+(?:и )?(?:фамилия|отчество)\S*)*|иван(?:ов)? иван\S*(?: иван\S*)?|(?:имя|ф\.?и\.?о\.?) (?:студента|участника|слушателя)|полное имя)$/iu;
const COURSE =
  /^(?:(?:the )?(?:course|program(?:me)?|training|subject)(?: ?(?:name|title))?(?: (?:goes )?here)?|(?:o.?quv )?kursi?(?: ?(?:nomi|mavzusi))?|(?:o.?quv )?dasturi?(?: ?nomi)?|курс(?: ?номи)?|(?:название|наименование|тема) (?:курса|программы|обучения))$/iu;
const START_LABEL =
  /^(?:start(?:ing)?(?: date)?|from|since|begin\S*(?: date)?|boshlan\S*(?: ?(?:sana|vaqt)\S*)?|дата начала|начало(?: обучения| курса)?|бошлан\S*(?: ?сана\S*)?)$/iu;
const DATE_LABEL =
  /^(?:(?:date|day)(?: of (?:issue|completion))?|(?:issue|issued|completion|end|award)(?: ?(?:date|on))?|(?:berilgan |tugash |tugagan )?sanas?i?|berilgan(?: (?:sana|vaqt)\S*)?|(?:берилган )?санас?и?|дата(?: (?:выдачи|окончания|завершения))?|выдан[оа]?)$/iu;
const HOURS_LABEL =
  /^(?:(?:academic |total |number of |credit )?hours?|duration|(?:akademik |jami )?soat(?:lar)?(?: ?(?:soni|hajmi))?|davomiyligi|(?:академ\S* |всего |количество |кол-во )?час(?:ы|ов|а)?|объ[её]м|соат(?:лар)?)$/iu;
const NUMBER_LABEL =
  /^(?:№|n[o°]\.?|(?:certificate|serial|registration|reg|id|cert)\.? ?(?:number|no|id|№|#)?|(?:sertifikat |ro.?yxat |qayd )?(?:raqam|tartib)\S*(?: ?raqam\S*)?|(?:номер|рег\S* ?номер)(?: сертификата)?|сертификат ?№|(?:сертификат )?рақами?)$/iu;
const QR = /^(?:qr(?:[ -]?(?:code|kod|код))?)$/iu;

const DATE_VALUE =
  /^(?:\d{1,2}\s?[./-]\s?\d{1,2}\s?[./-]\s?\d{2,4}|(?:DD|KK|КК|ДД)[./-](?:MM|OO|ОО|ММ)[./-](?:YYYY|YY|ЙЙЙЙ|ГГГГ|ГГ))$/iu;
const NUMBER_VALUE = /^(?:[A-ZА-Я]{0,4}[ -]?)?[\dX]{2,}(?:[-/ ]?[\dX]{2,})*$/u;
const HOURS_VALUE = /^\d{1,4}$/;
const HOURS_UNIT = /^(?:academic |akademik |академ\S* )?(?:soat|hour|hrs?\b|час|соат)/iu;

const isBlankLine = (p: TextPiece) => /^[\s_.…-]{3,}$/.test(p.text);

/** The text without brackets, quotes, underlines and the colon of a label. */
const clean = (text: string) =>
  text
    .replace(/[{}[\]<>«»"“”_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[:.,-]+$/, (end) => (end.includes('.') ? '.' : ''))
    .replace(/^(.{6,})\.$/, '$1')
    .trim();

export interface Suggestion {
  key: CertificateFieldKey;
  piece: TextPiece;
}

/** Guesses which text belongs to which field. Only suggestions: the admin confirms each one. */
export function suggestFields(pieces: TextPiece[]): Suggestion[] {
  const found = new Map<CertificateFieldKey, TextPiece>();
  const used = new Set<string>();
  const add = (key: CertificateFieldKey, piece: TextPiece | undefined) => {
    if (!piece || found.has(key) || used.has(piece.id)) return;
    found.set(key, piece);
    used.add(piece.id);
  };
  const isSameRow = (a: TextPiece, b: TextPiece) =>
    Math.abs(a.baseline - b.baseline) < Math.min(a.box.height, b.box.height) * 0.3;
  const gap = (a: TextPiece, b: TextPiece) => b.box.x - (a.box.x + a.box.width);
  const nextTo = (p: TextPiece) =>
    pieces
      .filter((o) => o !== p && isSameRow(o, p) && gap(p, o) > -0.5 && gap(p, o) < p.box.height * 6)
      .sort((a, b) => gap(p, a) - gap(p, b))[0];
  const before = (p: TextPiece) =>
    pieces
      .filter((o) => o !== p && isSameRow(o, p) && gap(o, p) > -0.5 && gap(o, p) < p.box.height * 6)
      .sort((a, b) => gap(a, p) - gap(b, p))[0];
  const matches = (re: RegExp) => pieces.filter((p) => re.test(clean(p.text)));

  // The biggest match: the sample name is larger than a "Name:" label elsewhere.
  const biggest = (list: TextPiece[]) => [...list].sort((a, b) => b.size - a.size)[0];
  const valueOrLabel = (label: TextPiece, value: RegExp) => {
    const next = nextTo(label);
    if (!next) return undefined;
    return value.test(clean(next.text)) || isBlankLine(next) ? next : undefined;
  };
  /** "Name: ________": the line to write on is the place, not the label. */
  const place = (p: TextPiece | undefined) => {
    const next = p && /:\s*$/.test(p.text) ? nextTo(p) : undefined;
    return next && isBlankLine(next) ? next : p;
  };

  add('fullName', place(biggest(matches(NAME))));
  add('courseTitle', place(biggest(matches(COURSE))));
  add('qrCode', matches(QR)[0]);

  for (const label of matches(START_LABEL)) add('startDate', valueOrLabel(label, DATE_VALUE));
  for (const label of matches(DATE_LABEL)) add('issueDate', valueOrLabel(label, DATE_VALUE));
  const dates = matches(DATE_VALUE).filter((p) => !used.has(p.id));
  // "01.01.2026 – 15.01.2026": the first is the start, the last is the end.
  if (dates.length > 1 && !found.has('startDate') && !found.has('issueDate')) {
    add('startDate', dates[0]);
    add('issueDate', dates.at(-1));
  }
  add('issueDate', dates[0]);
  if (!found.has('startDate')) {
    add(
      'startDate',
      matches(START_LABEL).find((p) => !/:\s*$/.test(p.text) && clean(p.text).length > 5),
    );
  }
  add(
    'issueDate',
    matches(DATE_LABEL).find((p) => !/:\s*$/.test(p.text)),
  );

  for (const p of matches(HOURS_VALUE)) {
    const next = nextTo(p);
    const label = before(p);
    if (
      (next && HOURS_UNIT.test(clean(next.text))) ||
      (label && HOURS_LABEL.test(clean(label.text)))
    ) {
      add('hours', p);
    }
  }
  for (const label of matches(NUMBER_LABEL))
    add('certificateId', valueOrLabel(label, NUMBER_VALUE));
  add(
    'certificateId',
    matches(NUMBER_LABEL).find(
      (p) => /number|raqam|номер|рақам|\b(?:no|id)\b/iu.test(p.text) && clean(p.text).length > 8,
    ),
  );
  return [...found].map(([key, piece]) => ({ key, piece }));
}
