import type { Config } from "@netlify/functions";
import { getEnv } from "./lib/db.ts";
import { getWhatsAppConfig, runCollectionCycle } from "./lib/collections.ts";

// Runs daily at 09:00 BRT (12:00 UTC) on published production deploys
export default async (req: Request) => {
  try {
    const body = await req.json().catch(() => ({}));
    console.log("Scheduled collection run triggered. Next run:", body?.next_run);

    const waConfig = await getWhatsAppConfig();
    if (waConfig.autoEnabled === false) {
      console.log("Automatic collections disabled in settings. Skipping.");
      return;
    }

    const origin = (getEnv("URL") || "https://credgestao.netlify.app").replace(/\/$/, "");
    const summary = await runCollectionCycle(origin, { force: false });
    console.log(
      `Collection cycle finished: processed=${summary.processed}, queued=${summary.totalInQueue}, provider=${summary.provider}`
    );
  } catch (err) {
    console.error("scheduled-collections error:", err);
  }
};

export const config: Config = {
  schedule: "0 12 * * *", // 09:00 America/Sao_Paulo (UTC-3)
};
