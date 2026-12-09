/**
 * Test-only HTTPS front for the e2e server, used by the admin specs.
 *
 * The admin's session cookie is `Secure` (src/lib/admin/cookies.ts) and stays that
 * way. WebKit outside macOS (Playwright's WebKit on Windows and Linux) stores such a
 * cookie from http://localhost but never sends it back, so the admin flows could not be
 * tested in WebKit over plain HTTP. This proxy serves https://127.0.0.1:<TLS_PORT> and
 * forwards every request to the `next start` server on http://127.0.0.1:<PORT>.
 *
 * The certificate is made with openssl when the proxy starts, valid for one day, in a
 * new temporary folder; nothing is committed and the folder is removed on exit. The
 * browsers accept it because the admin specs set `ignoreHTTPSErrors`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";

const target = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const port = Number(process.env.PLAYWRIGHT_TLS_PORT ?? target + 343);

const dir = mkdtempSync(path.join(os.tmpdir(), "e2e-tls-"));
const cleanup = () => rmSync(dir, { recursive: true, force: true });
process.on("exit", cleanup);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));

const keyFile = path.join(dir, "k.pem");
const certFile = path.join(dir, "c.pem");
execFileSync(
  "openssl",
  [
    "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes",
    "-keyout", keyFile, "-out", certFile, "-days", "1",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
  ],
  { stdio: "ignore" },
);
const tls = { key: readFileSync(keyFile), cert: readFileSync(certFile) };
cleanup();

const server = https.createServer(tls, (req, res) => {
  const upstream = http.request(
    {
      host: "127.0.0.1",
      port: target,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host ?? "" },
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.rawHeaders);
      answer.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});
// Node closes an idle keep-alive connection after 5 seconds. WebKit on Windows then
// reuses the closed connection for the next POST, cannot resend the body ("Send failed
// since rewinding of the data stream failed") and the fetch fails. So the proxy keeps
// idle connections open longer than the browser does; the browser closes them first.
server.keepAliveTimeout = 10 * 60_000;
server.headersTimeout = 10 * 60_000 + 1_000;
server.listen(port, "127.0.0.1");
