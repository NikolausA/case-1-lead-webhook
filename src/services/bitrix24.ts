/**
 * Клиент для интеграции с Битрикс24 (REST API).
 */

import { maskPhone, normalizePhone } from "../utils/phone.js";

type BitrixMultiField = {
  VALUE: string;
  VALUE_TYPE: string;
};

type BitrixFieldValue = string | number | BitrixMultiField[] | undefined;
type BitrixFields = Record<string, BitrixFieldValue>;

export interface Bitrix24Phone {
  VALUE: string;
  VALUE_TYPE?: string;
}

export interface Bitrix24Contact {
  ID: number;
  NAME?: string;
  LAST_NAME?: string;
  PHONE?: Bitrix24Phone[];
}

export interface Bitrix24Deal {
  ID: number;
  TITLE: string;
  CONTACT_ID?: number;
}

export interface ContactSearchResult {
  found: boolean;
  contact: Bitrix24Contact | null;
}

export interface CreateDealPayload {
  TITLE: string;
  CONTACT_ID: number;
  [key: string]: string | number;
}

class Bitrix24Service {
  private readonly webhookUrl: string;

  constructor(webhookUrl: string) {
    this.webhookUrl = webhookUrl.replace(/\/$/, "");
  }

  private async request<T>(
    method: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<T> {
    const url = `${this.webhookUrl}/${method}.json`;
    const body = JSON.stringify(params);

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
      signal,
    });

    if (!response.ok) {
      throw new Error(
        `Bitrix24 ${method} failed: ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      result?: T;
      error?: string;
      error_description?: string;
    };

    if (data.error) {
      throw new Error(
        `Bitrix24 ${method} error: ${data.error} — ${data.error_description ?? ""}`,
      );
    }

    return data.result as T;
  }

  /**
   * Ищет контакт по телефону через crm.contact.list.
   * Если несколько — возвращает первый найденный.
   */
  async findContactByPhone(
    phone: string,
    signal?: AbortSignal,
  ): Promise<ContactSearchResult> {
    const normalized = normalizePhone(phone);

    const contacts = await this.request<Bitrix24Contact[]>(
      "crm.contact.list",
      {
        filter: { PHONE: normalized },
        select: ["ID", "NAME", "LAST_NAME", "PHONE"],
      },
      signal,
    );

    if (!contacts || contacts.length === 0) {
      return { found: false, contact: null };
    }

    return { found: true, contact: contacts[0] };
  }

  /**
   * Создаёт контакт через crm.contact.add.
   */
  async createContact(
    fields: BitrixFields,
    signal?: AbortSignal,
  ): Promise<number> {
    const id = await this.request<number>(
      "crm.contact.add",
      { fields },
      signal,
    );
    return id;
  }

  /**
   * Создаёт сделку через crm.deal.add с таймаутом 8 сек.
   */
  async createDeal(
    payload: CreateDealPayload,
    signal?: AbortSignal,
  ): Promise<number> {
    const timeoutSignal = AbortSignal.timeout(8000);
    const combinedSignal = signal
      ? AbortSignal.any([signal, timeoutSignal])
      : timeoutSignal;

    const id = await this.request<number>(
      "crm.deal.add",
      { fields: payload },
      combinedSignal,
    );
    return id;
  }

  /**
   * Находит контакт по телефону или создаёт новый, а затем создаёт сделку.
   * Возвращает ID сделки.
   */
  async findOrCreateContactAndCreateDeal(
    phone: string,
    dealTitle: string,
    contactFields?: BitrixFields,
    signal?: AbortSignal,
  ): Promise<{ contactId: number; dealId: number }> {
    const normalized = normalizePhone(phone);

    if (!normalized) {
      throw new Error(
        `Неверный формат номера телефона: ${maskPhone(phone)}`,
      );
    }

    const search = await this.findContactByPhone(normalized, signal);

    let contactId: number;
    if (search.found && search.contact) {
      contactId = Number(search.contact.ID);
    } else {
      const createFields: BitrixFields = {
        ...(contactFields ?? {}),
        PHONE: [{ VALUE: normalized, VALUE_TYPE: "WORK" }],
      };
      contactId = await this.createContact(createFields, signal);
    }

    const dealId = await this.createDeal(
      { TITLE: dealTitle, CONTACT_ID: contactId },
      signal,
    );

    return { contactId, dealId };
  }
}

export { Bitrix24Service };
export default Bitrix24Service;
