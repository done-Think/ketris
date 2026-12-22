import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const script = new URL("../platform-billing.mjs", import.meta.url).href;
const secret = "test-only-platform-billing-secret-32-bytes";

function execute(mode, settings = {}, mock = "") {
  return spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from 'node:assert/strict';
    process.argv[2] = ${JSON.stringify(mode)};
    globalThis.fetch = async () => { throw new Error('Unexpected outbound request'); };
    ${mock}
    await import(${JSON.stringify(script)});
  `,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        PLATFORM_BILLING_SECRET: secret,
        PLATFORM_BILLING_APP_ORIGIN: "https://staging.example.test",
        GITHUB_REPOSITORY: "example/ketris",
        GITHUB_TOKEN: "test-only-github-token",
        ...settings,
      },
    },
  );
}

test("refuses insecure origins and missing secrets without network traffic", () => {
  for (const origin of [
    "http://staging.example.test",
    "https://user:pass@staging.example.test",
    "https://staging.example.test/path",
    "https://staging.example.test/?token=value",
  ]) {
    const result = execute("run", { PLATFORM_BILLING_APP_ORIGIN: origin });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /HTTPS application origin/);
  }
  const result = execute("run", { PLATFORM_BILLING_SECRET: "short" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PLATFORM_BILLING_SECRET is required/);
});

test("sends the Bearer only to the billing worker and reports the counts", () => {
  const result = execute(
    "run",
    {},
    `
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), 'https://staging.example.test/api/internal/platform/billing');
      assert.equal(init.headers.Authorization, ${JSON.stringify(`Bearer ${secret}`)});
      assert.equal(init.redirect, 'error');
      return Response.json({ trialsEnded: 1, invoicesCreated: 3 });
    };
  `,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /trialsEnded=1, invoicesCreated=3/);
  assert.ok(!result.stdout.includes(secret));
});

test("fails visibly for errors and malformed counts", () => {
  for (const mock of [
    `globalThis.fetch = async () => new Response('', { status: 503 });`,
    `globalThis.fetch = async () => Response.json({ invoicesCreated: -1 });`,
    `globalThis.fetch = async () => Response.json({ invoicesCreated: '2' });`,
    `globalThis.fetch = async () => Response.json({});`,
  ]) {
    assert.notEqual(execute("run", {}, mock).status, 0);
  }
});

test("dispatches the scheduled run to dev only with the workflow context", () => {
  assert.notEqual(execute("dispatch", { GITHUB_TOKEN: "" }).status, 0);
  const result = execute(
    "dispatch",
    {},
    `
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), 'https://api.github.com/repos/example/ketris/actions/workflows/platform-billing.yml/dispatches');
      assert.deepEqual(JSON.parse(init.body), { ref: 'dev' });
      return new Response(null, { status: 204 });
    };
  `,
  );
  assert.equal(result.status, 0, result.stderr);
});
