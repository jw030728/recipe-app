import { ImportError } from "./error";
import "server-only";
import { lookup } from "node:dns/promises";
import { request as http } from "node:http";
import { request as https } from "node:https";
import ipaddr from "ipaddr.js";
export const MAX_HTML = 1024 * 1024;
export function publicAddress(address: string) {
  try {
    const a = ipaddr.process(address);
    return (
      a.range() === "unicast" &&
      (a.kind() === "ipv4" || a.match(ipaddr.parse("2000::"), 3))
    );
  } catch {
    return false;
  }
}
export function importUrl(value: string) {
  const u = new URL(value);
  if (
    value.length > 2048 ||
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    (u.port && u.port !== (u.protocol === "https:" ? "443" : "80"))
  )
    throw new ImportError("공개 HTTP/HTTPS 레시피 URL을 입력해 주세요.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    (!host.includes(".") && !host.includes(":"))
  )
    throw new ImportError("내부 주소는 가져올 수 없어요.");
  if (ipaddr.isValid(host) && !publicAddress(host))
    throw new ImportError("내부 주소는 가져올 수 없어요.");
  u.hash = "";
  return u;
}
export type Resolver = (
  host: string,
) => Promise<{ address: string; family: number }[]>;
export async function pinnedAddress(
  u: URL,
  resolve: Resolver = (host) => lookup(host, { all: true, verbatim: true }),
) {
  const addresses = await resolve(u.hostname.replace(/^\[|\]$/g, ""));
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
    throw new ImportError("공개 인터넷 주소만 가져올 수 있어요.");
  return addresses[0];
}
function page(
  u: URL,
  address: { address: string; family: number },
  signal: AbortSignal,
): Promise<{
  status: number;
  headers: import("node:http").IncomingHttpHeaders;
  bytes: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const req = (u.protocol === "https:" ? https : http)(
      u,
      {
        agent: false,
        family: address.family,
        lookup: (_host, _options, cb) =>
          cb(null, address.address, address.family),
        signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
          "User-Agent": "HankkiRecipeImporter/1.0",
        },
      },
      (res) => {
        if (
          !res.socket.remoteAddress ||
          !publicAddress(res.socket.remoteAddress) ||
          ipaddr.process(res.socket.remoteAddress).toNormalizedString() !==
            ipaddr.process(address.address).toNormalizedString()
        ) {
          res.destroy();
          reject(new ImportError("연결 주소를 확인하지 못했어요."));
          return;
        }
        if ([301, 302, 303, 307, 308].includes(res.statusCode ?? 0)) {
          res.destroy();
          resolve({
            status: res.statusCode!,
            headers: res.headers,
            bytes: Buffer.alloc(0),
          });
          return;
        }
        if (res.statusCode !== 200) {
          res.destroy();
          reject(
            new ImportError(
              res.statusCode === 403 || res.statusCode === 429
                ? "사이트에서 접근을 제한했어요. 원문에서 직접 확인해 주세요."
                : "페이지를 가져오지 못했어요. URL과 공개 상태를 확인해 주세요.",
            ),
          );
          return;
        }
        if (
          !/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(
            res.headers["content-type"] ?? "",
          ) ||
          (res.headers["content-encoding"] &&
            res.headers["content-encoding"] !== "identity")
        ) {
          res.destroy();
          reject(new ImportError("지원하는 HTML 응답이 아니에요."));
          return;
        }
        if (Number(res.headers["content-length"]) > MAX_HTML) {
          res.destroy();
          reject(new ImportError("페이지 용량이 너무 커요."));
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_HTML) {
            res.destroy(new ImportError("페이지 용량이 너무 커요."));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve({
            status: 200,
            headers: res.headers,
            bytes: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on("error", () =>
      reject(
        new ImportError(
          signal.aborted
            ? "가져오기 제한 시간을 초과했어요."
            : "사이트에 연결하지 못했어요.",
        ),
      ),
    );
    req.end();
  });
}
export function decodeHtml(bytes: Buffer, type: string) {
  const charset =
    type.match(/charset\s*=\s*["']?([^\s;"']+)/i)?.[1] ??
    bytes
      .subarray(0, 4096)
      .toString("ascii")
      .match(/charset\s*=\s*["']?([^\s;"'/>]+)/i)?.[1] ??
    "utf-8";
  if (!/^(utf-?8|euc-kr|windows-1252|iso-8859-1|shift[_-]jis)$/i.test(charset))
    throw new ImportError("지원하지 않는 문자 인코딩이에요.");
  try {
    return new TextDecoder(charset, { fatal: true }).decode(bytes);
  } catch {
    throw new ImportError("문자 인코딩을 읽지 못했어요.");
  }
}
export async function fetchRecipePage(value: string) {
  const signal = AbortSignal.timeout(8000);
  let u = importUrl(value);
  for (let redirects = 0; redirects <= 3; redirects++) {
    if (signal.aborted)
      throw new ImportError("가져오기 제한 시간을 초과했어요.");
    const address = await Promise.race([
      pinnedAddress(u),
      new Promise<never>((_, reject) =>
        signal.addEventListener(
          "abort",
          () => reject(new ImportError("가져오기 제한 시간을 초과했어요.")),
          { once: true },
        ),
      ),
    ]);
    signal.throwIfAborted();
    const result = await page(u, address, signal);
    if (result.status !== 200) {
      if (!result.headers.location || redirects === 3)
        throw new ImportError("리다이렉트가 너무 많거나 올바르지 않아요.");
      u = importUrl(new URL(result.headers.location, u).href);
      continue;
    }
    return {
      url: u.href,
      html: decodeHtml(result.bytes, result.headers["content-type"] ?? ""),
    };
  }
  throw new ImportError("가져오지 못했어요.");
}
