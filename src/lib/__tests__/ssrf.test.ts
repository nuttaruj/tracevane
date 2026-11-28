import { describe, expect, it } from "vitest";
import {
  isPrivateOrReservedIp,
  safeFetchWithRedirects,
  SsrfBlockedError,
  validateAndResolveUrl,
} from "../ssrf";

describe("isPrivateOrReservedIp", () => {
  it("blocks private IPv4, loopback, link-local, CGNAT, and metadata ranges", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.12.1")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.100")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("100.64.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("0.0.0.0")).toBe(true);
  });

  it("blocks private/loopback/mapped IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("fc00::1")).toBe(true);
    expect(isPrivateOrReservedIp("fd00:ec2::254")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:7f00:1")).toBe(true);
  });

  it("allows public unicast IPv4 and IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
    expect(isPrivateOrReservedIp("1.1.1.1")).toBe(false);
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
  });
});

describe("validateAndResolveUrl", () => {
  const publicDns = async () => ["93.184.216.34"];

  it("rejects non-http(s) schemes and embedded credentials", async () => {
    await expect(validateAndResolveUrl("file:///etc/passwd", publicDns)).rejects.toThrow(
      SsrfBlockedError
    );
    await expect(validateAndResolveUrl("ftp://example.com", publicDns)).rejects.toThrow(
      SsrfBlockedError
    );
    await expect(
      validateAndResolveUrl("https://user:pass@example.com", publicDns)
    ).rejects.toThrow(SsrfBlockedError);
  });

  it("rejects localhost, internal hostnames, and DNS resolving to private IPs", async () => {
    await expect(validateAndResolveUrl("http://localhost:3000", publicDns)).rejects.toThrow(
      SsrfBlockedError
    );
    await expect(
      validateAndResolveUrl("http://metadata.google.internal/computeMetadata/v1/", publicDns)
    ).rejects.toThrow(SsrfBlockedError);
    await expect(
      validateAndResolveUrl("https://rebind.example.com", async () => ["10.10.0.1"])
    ).rejects.toThrow(SsrfBlockedError);
  });

  it("accepts valid public URLs", async () => {
    const res = await validateAndResolveUrl("https://example.com/path", publicDns);
    expect(res.url.hostname).toBe("example.com");
    expect(res.resolvedIps).toEqual(["93.184.216.34"]);
  });
});

describe("safeFetchWithRedirects", () => {
  it("blocks SSRF on redirect hops (not just initial URL)", async () => {
    const fakeDns = async (host: string) => {
      if (host === "public.example") return ["93.184.216.34"];
      if (host === "internal.example") return ["169.254.169.254"];
      return ["93.184.216.34"];
    };

    const fakeFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { Location: "http://169.254.169.254/latest/meta-data/" },
      });

    await expect(
      safeFetchWithRedirects("https://public.example", {
        dnsLookup: fakeDns,
        fetchImpl: fakeFetch,
      })
    ).rejects.toThrow(SsrfBlockedError);
  });

  it("follows safe public redirects and records redirect chain", async () => {
    const fakeDns = async () => ["93.184.216.34"];
    let calls = 0;
    const fakeFetch: typeof fetch = async () => {
      calls++;
      if (calls === 1) {
        return new Response(null, {
          status: 301,
          headers: { Location: "https://www.example.com/" },
        });
      }
      return new Response("<html><title>Example</title></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };

    const res = await safeFetchWithRedirects("https://example.com", {
      dnsLookup: fakeDns,
      fetchImpl: fakeFetch,
    });

    expect(res.finalUrl).toBe("https://www.example.com/");
    expect(res.status).toBe(200);
    expect(res.redirectChain).toHaveLength(2);
    expect(res.redirectChain[0]?.status).toBe(301);
  });
});
