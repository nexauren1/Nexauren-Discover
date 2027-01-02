import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../rebuild-site/js");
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

test("Discover uses the previously verified working app entry point", () => {
  assert.ok(index.includes('<script type="module" src="/js/app.js?v=20270102-admin-products-featured-1"></script>'));
  assert.ok(!index.includes('/js/runtime-20270101-3/app.js'));
});

test("all app startup modules exist in the deployed JavaScript tree", () => {
  for (const file of modules) {
    assert.ok(existsSync(path.join(root, file)), "missing app module: " + file);
  }
});

test("every local app import resolves to a deployed module", () => {
  for (const file of modules) {
    const absolute = path.join(root, file);
    const source = readFileSync(absolute, "utf8");
    const specifiers = [...source.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map(match => match[1]);
    for (const specifier of specifiers) {
      if (!specifier.startsWith("./") && !specifier.startsWith("../")) continue;
      const target = path.resolve(path.dirname(absolute), specifier.split("?")[0]);
      assert.ok(target.startsWith(root + path.sep), file + " escapes the deployed app tree: " + specifier);
      assert.ok(existsSync(target), file + " imports a missing module: " + specifier);
    }
  }
});

test("both deployed Admin module copies contain valid quoted markup", () => {
  const adminFiles = [
    path.join(root, "pages/admin.js"),
    path.resolve(root, "runtime-20270101-3/pages/admin.js")
  ];
  for (const file of adminFiles) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /^\\s*<(?:span|div|section|p|a|button)\\b/m);
    assert.ok(source.includes("'<span>'+esc(row.comments ?? 0)+' comments</span>'"));
  }
});
