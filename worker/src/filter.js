// Первый фильтр до ручной проверки. Он не заменяет модератора: всё прошедшее всё равно ждёт одобрения.
const LINK = /(https?:\/\/|www\.|t\.me\b|@[a-z0-9_]{4,}|[\p{L}0-9-]{2,}\.(ru|рф|com|net|org|me|io|su|xyz|click|top|info)(?![\p{L}0-9]))/iu;
const PHONE = /(?:\+?\d[\s()\-.]*){7,}/;
const MAIL = /\S+@\S+\.\S+/;
const BAD = /(?<![а-яё])(?:[а-яё]{0,3}(?:хуй|хуе|хуё|хуя|пизд|еба|ёба|ебу|ебл)[а-яё]*|бля(?:дь|ть)?[а-яё]*|сука|суки|мудак[а-яё]*|пидор[а-яё]*|пидар[а-яё]*)|\b(?:fuck\w*|shit|cunt|nigg\w*|faggot)\b/iu;
const LOOKALIKE = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у' };

export function reject(text) {
  const t = text.normalize('NFKC').toLowerCase();
  if (MAIL.test(t)) return 'адрес почты';
  if (LINK.test(t)) return 'ссылка или имя пользователя';
  if (PHONE.test(t)) return 'номер телефона';
  const ru = /[а-яё]/.test(t) ? t.replace(/[aeopcxy]/g, ch => LOOKALIKE[ch]) : t;
  if (BAD.test(t) || BAD.test(ru)) return 'грубые слова';
  return null;
}
