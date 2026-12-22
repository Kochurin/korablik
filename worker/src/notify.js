// Тексты будущих уведомлений в Telegram. Бота пока нет: модуль только решает, о чём и когда писать.
import { CASES, upTo } from '../../src/text.js';

/** События между двумя проверками: впадения, крупные города, конец пути. */
export function dueNotices(plan, since, now) {
  return plan.events
    .filter(e => e.t > since && e.t <= now && (e.type !== 'city' || e.pop >= 100000))
    .map(e => e.type === 'city' ? `Кораблик проходит город ${e.ru}` : e.type === 'join' ? `Кораблик впал ${CASES[e.into][1]}` : `Кораблик доплыл ${upTo(e.ru)}`);
}
