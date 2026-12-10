import { createApp } from "./app.js";
if (!process.env.RESTOREHUB_WEBHOOK_SECRET) throw new Error("RESTOREHUB_WEBHOOK_SECRET is required");
const port = process.env.PORT ?? 3000;
createApp().listen(port, () => console.log(`listening on http://localhost:${port}/webhooks/restorehub`));
