import { cp, mkdir, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const output = new URL("dist/", root);
await mkdir(output, { recursive: true });
for (const name of ["index.html", "assets", "css", "js"]) {
  await cp(new URL(name, root), new URL(name, output), { recursive: true });
}
if (process.env.FIREBASE_WEB_CONFIG) {
  const config = JSON.parse(process.env.FIREBASE_WEB_CONFIG);
  const required = ["apiKey", "authDomain", "projectId", "appId"];
  if (required.some(key => typeof config?.[key] !== "string" || !config[key])) {
    throw new Error("FIREBASE_WEB_CONFIG cần cấu hình Web App đầy đủ.");
  }
  const keys = [...required, "storageBucket", "messagingSenderId"];
  const publicConfig = Object.fromEntries(keys.filter(key => typeof config[key] === "string" && config[key]).map(key => [key, config[key]]));
  if (config.equipmentThumbnails === true) publicConfig.equipmentThumbnails = true;
  await writeFile(new URL("js/firebase-config.js", output), `export const firebaseConfig = ${JSON.stringify(publicConfig, null, 2)};\n`);
}
console.log("Đã tạo bản triển khai trong dist/");
