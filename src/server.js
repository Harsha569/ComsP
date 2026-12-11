import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const PORT = Number(process.env.PORT) || 3000;
const dataDir = path.join(rootDir, "data");
const publicDir = path.join(rootDir, "public");

const server = createApp({ dataDir, publicDir });

server.listen(PORT, () => {
  console.log(`VNRVJIET Complaint Portal running at http://localhost:${PORT}/`);
});
