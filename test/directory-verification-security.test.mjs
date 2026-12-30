import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIpAddress } from "../worker/directory/verification-security.js";
import { readFileSync } from "node:fs";

test("accepts public IPv4 and IPv6 DNS answers", () => {
  for (const address of [
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888"
  ]) {
    assert.equal(isPublicIpAddress(address), true, address);
  }
});

test("rejects private, loopback, link-local, documentation and reserved IPv4 ranges", () => {
  for (const address of [
    "0.0.0.0","10.0.0.1","100.64.0.1","127.0.0.1","169.254.1.1",
    "172.16.0.1","172.31.255.254","192.0.0.1","192.0.2.1",
    "192.88.99.1","192.168.1.1","198.18.0.1","198.51.100.1",
    "203.0.113.1","224.0.0.1","255.255.255.255"
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
});

test("rejects non-global IPv6 ranges and malformed addresses", () => {
  for (const address of [
    "::","::1","fc00::1","fd12:3456::1","fe80::1","ff02::1",
    "2001:db8::1","2001:10::1","2001:20::1","2002::1",
    "not-an-ip","example.com",""
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
});

test("owner verification validates DNS answers before fetching and keeps its timeout through body reads", () => {
  const owners = readFileSync(new URL("../worker/directory/owners.js", import.meta.url), "utf8");
  assert.ok(owners.includes("assertPublicDnsHost(target.hostname,controller.signal)"));
  assert.ok(owners.includes("https://cloudflare-dns.com/dns-query"));
  assert.ok(owners.includes("isPublicIpAddress(address)"));
  assert.ok(owners.includes("return await readLimitedHtml(response)"));
  assert.ok(owners.includes("finally{clearTimeout(timeout);}"));
  assert.ok(owners.includes('redirect:"manual"'));
});
