import dns from "dns/promises";
import net from "net";

export interface SsrfValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "169.254.169.254",
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, loopback
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata (AWS/GCP/Azure)
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT (RFC6598)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function ipv4FromUint32(val: number): string {
  return [
    (val >>> 24) & 0xff,
    (val >>> 16) & 0xff,
    (val >>> 8) & 0xff,
    val & 0xff,
  ].join(".");
}

/**
 * Expands any valid IPv6 literal (including compressed `::` and mixed IPv4 tails
 * such as `::ffff:127.0.0.1` or WHATWG-normalized `::ffff:7f00:1`) into a 128-bit BigInt.
 * Returns null if malformed (callers treat null as blocked / fail-closed).
 */
function parseIpv6ToBigInt(rawIp: string): bigint | null {
  const ip = rawIp.toLowerCase().split("%")[0]; // Strip any zone index (%eth0)
  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const hextets: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        // Dotted-quad IPv4 suffix is only valid as the final token
        if (i !== tokens.length - 1 || !net.isIPv4(tok)) return null;
        const octets = tok.split(".").map(Number);
        hextets.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        hextets.push(parseInt(tok, 16));
      }
    }
    return hextets;
  };

  const left = parseSide(doubleColonParts[0]);
  const right = doubleColonParts.length === 2 ? parseSide(doubleColonParts[1]) : [];
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length);
  if (doubleColonParts.length === 1 && missing !== 0) return null;
  if (doubleColonParts.length === 2 && missing < 1) return null;

  const full = [...left, ...Array<number>(missing).fill(0), ...right];
  if (full.length !== 8) return null;

  let value = BigInt(0);
  for (const h of full) {
    value = (value << BigInt(16)) | BigInt(h);
  }
  return value;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const v = parseIpv6ToBigInt(ip);
  if (v === null) return true; // Fail closed on unparseable IPv6

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (v === BigInt(0) || v === BigInt(1)) return true;

  const top16 = Number((v >> BigInt(112)) & BigInt(0xffff));
  const top32 = Number((v >> BigInt(96)) & BigInt(0xffffffff));
  const lower32 = Number(v & BigInt(0xffffffff));

  // IPv4-mapped (::ffff:0:0/96) — covers both ::ffff:127.0.0.1 and WHATWG ::ffff:7f00:1
  if ((v >> BigInt(32)) === BigInt(0xffff)) {
    return isPrivateOrReservedIpv4(ipv4FromUint32(lower32));
  }
  // IPv4-compatible deprecated range (::/96)
  if ((v >> BigInt(32)) === BigInt(0)) {
    return isPrivateOrReservedIpv4(ipv4FromUint32(lower32));
  }
  // IPv4-translated (::ffff:0:0:0/96)
  if ((v >> BigInt(32)) === BigInt("0xffff00000000")) {
    return isPrivateOrReservedIpv4(ipv4FromUint32(lower32));
  }
  // NAT64 well-known prefix (64:ff9b::/96) and local-use (64:ff9b:1::/48)
  if ((v >> BigInt(32)) === BigInt("0x0064ff9b0000000000000000")) {
    return isPrivateOrReservedIpv4(ipv4FromUint32(lower32));
  }
  if ((v >> BigInt(80)) === BigInt("0x0064ff9b0001")) return true;

  // 6to4 (2002::/16) — embeds IPv4 in bits 16..47
  if (top16 === 0x2002) {
    const embeddedV4 = Number((v >> BigInt(80)) & BigInt(0xffffffff));
    return isPrivateOrReservedIpv4(ipv4FromUint32(embeddedV4));
  }

  // Unique local fc00::/7
  if ((top16 & 0xfe00) === 0xfc00) return true;
  // Link-local fe80::/10
  if ((top16 & 0xffc0) === 0xfe80) return true;
  // Multicast ff00::/8
  if ((top16 & 0xff00) === 0xff00) return true;
  // Teredo tunneling (2001:0000::/32) & documentation (2001:db8::/32)
  if (top32 === 0x20010000 || top32 === 0x20010db8) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIpv4(ip);
  if (version === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

/**
 * Outbound HTTPS & SSRF filter (SECURITY_THREAT_MODEL.md THR-EX-001 / THR-INFRA-008).
 * Rejects non-HTTPS schemes, embedded credentials, trailing-dot internal FQDNs,
 * RFC1918 / loopback / cloud metadata / IPv4-mapped IPv6 / NAT64 / 6to4 / multicast IPs.
 */
export function validateOutboundWebhookUrl(rawUrl: string): SsrfValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "https:") {
    return { allowed: false, reason: "Only HTTPS endpoints are permitted." };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: "Credentials embedded inside URLs are forbidden." };
  }

  // Strip IPv6 brackets and trailing FQDN dots (blocks `localhost.` and `metadata.google.internal.`)
  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");

  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".home.arpa")
  ) {
    return { allowed: false, reason: `Blocked internal or metadata hostname "${host}".` };
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(host)) {
    return { allowed: false, reason: `Blocked private or reserved IPv4 address "${host}".` };
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(host)) {
    return { allowed: false, reason: `Blocked private or reserved IPv6 address "${host}".` };
  }

  return { allowed: true, normalizedUrl: parsed.toString() };
}

/**
 * Runtime DNS-resolving SSRF guard (THR-INFRA-008).
 * Runs syntactic validation AND verifies that every DNS A/AAAA record resolves
 * strictly to public routable IP space before issuing any server-side HTTPS call.
 */
export async function assertPublicWebhookDestination(
  rawUrl: string
): Promise<SsrfValidationResult> {
  const staticCheck = validateOutboundWebhookUrl(rawUrl);
  if (!staticCheck.allowed || !staticCheck.normalizedUrl) {
    return staticCheck;
  }

  const parsed = new URL(staticCheck.normalizedUrl);
  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");

  // IP literals already passed static validation
  if (net.isIP(host) !== 0) {
    return staticCheck;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records.length) {
      return { allowed: false, reason: `Webhook hostname "${host}" did not resolve.` };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          allowed: false,
          reason: `Webhook hostname "${host}" resolved to blocked private/reserved address.`,
        };
      }
    }
    return staticCheck;
  } catch {
    return {
      allowed: false,
      reason: `Failed to resolve webhook hostname "${host}" safely.`,
    };
  }
}
