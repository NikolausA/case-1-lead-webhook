import { maskPhone } from "../utils/phone";

export interface TelegramConfig {
  botToken: string;
  chatId: string | number;
}

export interface TelegramSendResult {
  ok: boolean;
  result?: {
    message_id: number;
    date: number;
    chat: {
      id: number;
      type: string;
      first_name?: string;
      username?: string;
    };
  };
  error_code?: number;
  description?: string;
}

export interface NewLeadNotification {
  name: string | null | undefined;
  phone: string;
  comment: string | null | undefined;
  source?: string | null | undefined;
}

class TelegramService {
  private readonly botToken: string;
  private readonly chatId: string | number;
  private readonly baseUrl: string;

  constructor(config: TelegramConfig) {
    this.botToken = config.botToken;
    this.chatId = config.chatId;
    this.baseUrl = `https://api.telegram.org/bot${this.botToken}`;
  }

  private async request<T>(method: string, body: Record<string, unknown>): Promise<T> {
    const url = `${this.baseUrl}/${method}`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      result?: T;
      error_code?: number;
      description?: string;
    };

    if (!response.ok || !data.ok) {
      throw new Error(`Telegram ${method} error: ${data.description ?? response.statusText}`);
    }

    return data.result as T;
  }

  async sendMessage(text: string): Promise<TelegramSendResult> {
    return this.request<TelegramSendResult>("sendMessage", {
      chat_id: this.chatId,
      text,
      parse_mode: "HTML",
    });
  }

  /**
   * Отправляет уведомление о новой заявке.
   * Телефон маскируется для логов/уведомления через maskPhone.
   */
  async sendNewLeadNotification(lead: NewLeadNotification): Promise<TelegramSendResult> {
    const masked = maskPhone(lead.phone);

    const lines: string[] = ["🔔 Новая заявка"];
    if (lead.name) {
      lines.push(`Имя: ${lead.name}`);
    }
    lines.push(`Телефон: ${masked}`);
    if (lead.comment) {
      lines.push(`Комментарий: ${lead.comment}`);
    }
    if (lead.source) {
      lines.push(`Источник: ${lead.source}`);
    }

    return this.sendMessage(lines.join("\n"));
  }
}

export { TelegramService };
export default TelegramService;
