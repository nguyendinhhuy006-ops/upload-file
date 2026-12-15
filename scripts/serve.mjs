import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
};
const port = Number(process.env.PORT || 4173);
const base = new URL(process.argv.includes("--dist") ? "../dist/" : "../", import.meta.url);
createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = ["/", "/dang-nhap", "/dat-lai-mat-khau"].includes(pathname.replace(/\/$/, "") || "/") ? "/index.html" : pathname;
    if (!/^\/(?:index\.html|(?:assets|css|js)\/[a-z0-9][a-z0-9.-]*\.(?:woff2|jpg|js|css))$/i.test(file)) {
      response.writeHead(404).end("Không tìm thấy.");
      return;
    }
    const body = await readFile(new URL(file.slice(1), base));
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(file)],
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404).end("Không tìm thấy.");
  }
}).listen(port, "127.0.0.1", () => console.log(`Ứng dụng chạy tại http://localhost:${port}`));
