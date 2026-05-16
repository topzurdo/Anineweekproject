import { randomUUID } from "node:crypto";
import { env } from "../env";

/**
 * ЮKassa клиент.
 *
 * Поддерживает создание разовых платежей и recurring (для платных подписок).
 * Для recurring требуется согласование с менеджером ЮKassa (1-3 дня).
 *
 * Подключение для самозанятого:
 * - Комиссия: 3.5% (от 2.8% для recurring при больших оборотах)
 * - Лимиты: 500 000₽/мес с карт, 2.4 млн₽/год общий доход
 */

interface CreatePaymentParams {
  amountRub: number;
  description: string;
  returnUrl: string;
  customerEmail?: string;
  savePaymentMethod?: boolean;
  metadata?: Record<string, string>;
}

interface YooKassaPayment {
  id: string;
  status: "pending" | "waiting_for_capture" | "succeeded" | "canceled";
  paid: boolean;
  amount: { value: string; currency: "RUB" };
  confirmation?: { confirmation_url?: string };
  payment_method?: { id: string; saved: boolean };
  metadata?: Record<string, string>;
}

function getAuth(): string {
  const shopId = env.YOOKASSA_SHOP_ID;
  const secret = env.YOOKASSA_SECRET_KEY;
  if (!shopId || !secret) throw new Error("YOOKASSA credentials missing in env");
  return Buffer.from(`${shopId}:${secret}`).toString("base64");
}

export async function createPayment(params: CreatePaymentParams): Promise<YooKassaPayment> {
  const auth = getAuth();
  const idempotenceKey = randomUUID();

  const res = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Idempotence-Key": idempotenceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: { value: params.amountRub.toFixed(2), currency: "RUB" },
      capture: true,
      description: params.description,
      confirmation: { type: "redirect", return_url: params.returnUrl },
      save_payment_method: params.savePaymentMethod ?? false,
      receipt: params.customerEmail
        ? {
            customer: { email: params.customerEmail },
            items: [
              {
                description: params.description,
                quantity: "1.00",
                amount: { value: params.amountRub.toFixed(2), currency: "RUB" },
                vat_code: 1,
                payment_subject: "service",
                payment_mode: "full_payment",
              },
            ],
          }
        : undefined,
      metadata: params.metadata,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`YooKassa createPayment failed: ${res.status} ${text}`);
  }

  return (await res.json()) as YooKassaPayment;
}

interface ChargeRecurrentParams {
  paymentMethodId: string;
  amountRub: number;
  description: string;
  metadata?: Record<string, string>;
}

export async function chargeRecurrent(params: ChargeRecurrentParams): Promise<YooKassaPayment> {
  const auth = getAuth();
  const idempotenceKey = randomUUID();

  const res = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Idempotence-Key": idempotenceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: { value: params.amountRub.toFixed(2), currency: "RUB" },
      capture: true,
      description: params.description,
      payment_method_id: params.paymentMethodId,
      metadata: params.metadata,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`YooKassa chargeRecurrent failed: ${res.status} ${text}`);
  }

  return (await res.json()) as YooKassaPayment;
}

export async function getPayment(paymentId: string): Promise<YooKassaPayment> {
  const auth = getAuth();
  const res = await fetch(`https://api.yookassa.ru/v3/payments/${paymentId}`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) throw new Error(`YooKassa getPayment failed: ${res.status}`);
  return (await res.json()) as YooKassaPayment;
}

/**
 * Верификация webhook от ЮKassa.
 * ЮKassa не подписывает webhook'и стандартным HMAC — рекомендуется проверять
 * IP-источника + получать платеж через API, чтобы убедиться в данных.
 */
export function verifyWebhookSource(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  // Доверенные IP ЮKassa
  const trustedIps = [
    "185.71.76.0/27",
    "185.71.77.0/27",
    "77.75.153.0/25",
    "77.75.156.11",
    "77.75.156.35",
    "77.75.154.128/25",
    "2a02:5180::/32",
  ];
  // На MVP полагаемся на проверку платежа через API после получения webhook
  // Полная IP-валидация — на v2
  void req;
  void trustedIps;
  return true;
}
