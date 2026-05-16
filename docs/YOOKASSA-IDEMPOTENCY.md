# ЮKassa webhook — идемпотентность

При повторной доставке webhook `payment.succeeded` без защиты подписка может продлеваться или перезаписываться лишний раз.

## Решение в коде

- Файл [`src/app/api/billing/webhook/route.ts`](../src/app/api/billing/webhook/route.ts): успешное применение `payment.succeeded` выполняется в транзакции после вставки в таблицу **`billing_webhook_dedup`** по первичному ключу `payment_id`; при конфликте строка не вставляется и ответ `{"ok":true,"duplicate":true}` без изменений в БД.
- Миграция: [`drizzle/0004_billing_webhook_dedup.sql`](../drizzle/0004_billing_webhook_dedup.sql). Примените вместе с остальными миграциями (`npm run db:migrate` / см. ваш процесс Drizzle).

## Recurring

Списание автоплатежей по сохранённому `payment_method_id` — отдельная ветка продукта (см. `chargeRecurrent` в `yookassa.ts`); её end-to-end нужно прогонять в тестовом магазине ЮKassa с реальными webhook’ами.
