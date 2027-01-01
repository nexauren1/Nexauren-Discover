import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../rebuild-site/js/runtime-20270101-3");
const index = readFileSync(new URL("../rebuild-site/index.html", import.meta.url), "utf8");
const modules = [
  "app.js",
  "analytics.js",
  "components.js",
  "data.js",
  "firebase-auth.js",
  "utils.js",
  "pages/account.js",
  "pages/admin.js",
  "pages/public.js",
  "pages/studio.js"
];

test("Discover HTML loads the immutable versioned module entry point", () => {
  assert.ok(index.includes('<script type="module" src="/js/runtime-20270101-3/app.js"></script>'));
  assert.ok(!index.includes('<script type="module" src="/js/app.js'));
});

test("every startup module exists inside the versioned runtime directory", () => {
  for (const file of modules) {
    assert.ok(existsSync(path.join(root, file)), "missing runtime module: " + file);
  }
});

test("all local static imports resolve inside the versioned runtime directory", () => {
  for (const file of modules) {
    const absolute = path.join(root, file);
    const source = readFileSync(absolute, "utf8");
    const specifiers = [...source.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map(match => match[1]);
    for (const specifier of specifiers) {
      if (!specifier.startsWith("./") && !specifier.startsWith("../")) continue;
      const target = path.resolve(path.dirname(absolute), specifier.split("?")[0]);
      assert.ok(target.startsWith(root + path.sep), file + " escapes the immutable runtime directory: " + specifier);
      assert.ok(existsSync(target), file + " imports a missing module: " + specifier);
    }
    assert.doesNotMatch(source, /from\s*["'][^"']+\.js\?v=/, file + " still uses query-only cache busting");
  }
});
