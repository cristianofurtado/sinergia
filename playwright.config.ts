import fs from "node:fs";
import { chromium, defineConfig } from "@playwright/test";

const hasBundledChromium = fs.existsSync(chromium.executablePath());
const PORT = Number(process.env.PLAYWRIGHT_PORT || 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: BASE_URL,
    ...(hasBundledChromium ? {} : { channel: "chrome" }),
  },
  webServer: {
    command: `npm run start -- -H 127.0.0.1 -p ${PORT}`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 30000,
  },
});
