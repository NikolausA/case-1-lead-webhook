import express, { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Bitrix24Service } from "./services/bitrix24";
import { TelegramService } from "./services/telegram";
import { maskPhone } from "./utils/phone";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const leadSchema = z.object({
  name: z.string().min(1).optional().nullable(),
  phone: z.string().min(1),
  comment: z.string().optional().nullable(),
  source: z.string().optional().nullable(),
});

type LeadInput = z.infer<typeof leadSchema>;

const app = express();

app.use(
  express.json({
    verify: (_req: Request, _res: Response, buf: Buffer) => {
      _req.rawBody = buf;
    },
  }),
);

app.post("/leads", async (req: Request, res: Response, next: NextFunction) => {
  const parseResult = leadSchema.safeParse(req.body);

  if (!parseResult.success) {
    res.status(400).json({
      error: "Validation failed",
      details: parseResult.error.flatten(),
    });
    return;
  }

  const lead: LeadInput = parseResult.data;

  // Мгновенный ответ клиенту
  res.status(200).json({ status: "accepted" });

  // Фоновая обработка: Битрикс24 + Telegram через setImmediate
  setImmediate(async () => {
    try {
      const webhookUrl = process.env.BITRIX24_WEBHOOK_URL;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const chatId = process.env.TELEGRAM_CHAT_ID;

      if (!webhookUrl || !botToken || !chatId) {
        throw new Error("Missing Bitrix24 or Telegram environment variables");
      }

      const bitrix24 = new Bitrix24Service(webhookUrl);
      const telegram = new TelegramService({ botToken, chatId });

      const { dealId } = await bitrix24.findOrCreateContactAndCreateDeal(
        lead.phone,
        `Заявка от ${lead.name ?? "клиента"}`,
        {
          ...(lead.name ? { NAME: lead.name } : {}),
          ...(lead.comment ? { COMMENT: lead.comment } : {}),
        },
      );

      await telegram.sendNewLeadNotification({
        name: lead.name,
        phone: lead.phone,
        comment: lead.comment,
        source: lead.source,
      });

      console.log(
        `Lead processed: dealId=${dealId}, phone=${maskPhone(lead.phone)}`,
      );
    } catch (error) {
      const cause =
        error instanceof Error
          ? (error as Error & { cause?: unknown }).cause
          : undefined;
      console.error("Background lead processing failed:", error, cause);
      const message = error instanceof Error ? error.message : String(error);
      console.error("Background lead processing failed:", message);
    }
  });
});

const PORT = Number(process.env.PORT ?? "3000");

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

export default app;
