/**
 * Нормализация и маскирование номеров телефонов РФ.
 */

const DIGIT_REGEX = /\d/g;

/**
 * Приводит телефон РФ к каноническому виду +7XXXXXXXXXX.
 * Принимает форматы: 8XXXXXXXXXX, +7XXXXXXXXXX, 7XXXXXXXXXX,
 * 8 (XXX) XXX-XX-XX, +7 XXX XXX XX XX и т.п.
 * Возвращает null, если после очистки не ровно 10 или 11 цифр (с учётом 8/7).
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.match(DIGIT_REGEX)?.join("") ?? "";

  if (digits.length === 11 && digits.startsWith("8")) {
    return `+7${digits.slice(1)}`;
  }

  if (digits.length === 11 && digits.startsWith("7")) {
    return `+7${digits.slice(1)}`;
  }

  if (digits.length === 10) {
    return `+7${digits}`;
  }

  return null;
}

/**
 * Маскирует номер для логов: оставляет код страны и последние 4 цифры,
 * среднюю часть заменяет звёздочками. Невалидные номера возвращаются как "[invalid phone]".
 */
export function maskPhone(raw: string): string {
  const normalized = normalizePhone(raw);
  if (normalized === null) {
    return "[invalid phone]";
  }

  const tail = normalized.slice(-4);
  const prefix = "+7";
  const maskedMiddle = "*".repeat(normalized.length - prefix.length - tail.length);
  return `${prefix}${maskedMiddle}${tail}`;
}
