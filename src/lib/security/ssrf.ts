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
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, loopback
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // Unique local
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true; // Link-local
  }
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
  }
  return false;
}

/**
 * Outbound HTTPS & SSRF filter (SECURITY_THREAT_MODEL.md THR-EX-001).
 * Rejects non-HTTPS schemes, embedded credentials, private RFC1918 / loopback / metadata IPs,
 * and internal corporate DNS suffixes before any executor/integration webhook is saved or called.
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

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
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
