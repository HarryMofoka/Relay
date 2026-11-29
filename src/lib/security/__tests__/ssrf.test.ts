import { describe, expect, it } from "vitest";
import { validateOutboundWebhookUrl } from "@/lib/security/ssrf";

describe("Outbound HTTPS & SSRF Protection (THR-EX-001 / THR-INFRA-008)", () => {
  it("allows clean public HTTPS URLs", () => {
    const res = validateOutboundWebhookUrl("https://hooks.example.com/relay/webhook");
    expect(res.allowed).toBe(true);
    expect(res.normalizedUrl).toBe("https://hooks.example.com/relay/webhook");
  });

  it("blocks IPv4-mapped IPv6 addresses even after WHATWG URL hex normalization", () => {
    expect(validateOutboundWebhookUrl("https://[::ffff:127.0.0.1]/admin").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[::ffff:169.254.169.254]/latest/meta-data").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[::ffff:10.0.0.5]/internal").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[::ffff:7f00:1]/admin").allowed).toBe(false);
  });

  it("blocks trailing-dot internal FQDNs and reserved IPv6 tunneling ranges", () => {
    expect(validateOutboundWebhookUrl("https://localhost./").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://metadata.google.internal./").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://service.local./hook").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[64:ff9b::127.0.0.1]/").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[2002:7f00:0001::1]/").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[::127.0.0.1]/").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://[ff02::1]/").allowed).toBe(false);
  });

  it("blocks plain HTTP and embedded URL credentials", () => {
    expect(validateOutboundWebhookUrl("http://hooks.example.com/relay").allowed).toBe(false);
    expect(validateOutboundWebhookUrl("https://user:pass@hooks.example.com/relay").allowed).toBe(false);
  });
});
