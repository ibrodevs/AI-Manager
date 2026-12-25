/**
 * Правила, по которым кабинет разбирает текст в данных: это не подписи интерфейса.
 * Живут отдельно от компонентов, чтобы кириллица в components/ означала только одно — забытый перевод.
 */

/** Приветствие говорит, что отвечает AI. То же правило проверяет действие updateAssistant. */
export const disclosesAi = (greeting: string) => /виртуальн|ассистент|помощник|бот|AI|ИИ/i.test(greeting);

/** AI сам сказал клиенту, что ответа в анкете нет */
export const admitsGap = (reply: string) => /уточнит администратор/i.test(reply);

/** Метка контакта, которую ставят и люди, и сервер */
export const isComplaintTag = (tag: string) => /^(complaint|жалоба)$/i.test(tag);

/** «Нет» в ячейке таблицы: набрано руками, вставлено из Excel или показано на языке интерфейса */
export const meansNo = (cell: string) => /^(нет|жок|no|false|0)$/i.test(cell);

/** Первая цена в тексте ответа: «1 500 сом» → { text, amount } */
export function priceIn(text: string): { text: string; amount: number } | null {
  const m = text.match(/(\d[\d\s]*)\s*(сом|тенге|руб)/i);
  return m ? { text: m[0], amount: Number(m[1]!.replace(/\s/g, "")) } : null;
}

/** Комментарий по кускам: упоминания коллег — отдельно. Имена бывают и с кыргызскими буквами (Өмүр, Үсөн). */
export const splitMentions = (comment: string) => comment.split(/(@\p{Lu}\p{Ll}+)/u);
/** Начатое в конце текста упоминание: что набрали после @ */
export const mentionQuery = (text: string) => text.match(/@(\p{L}*)$/u)?.[1];
export const completeMention = (text: string, name: string) => text.replace(/@\p{L}*$/u, `@${name} `);
