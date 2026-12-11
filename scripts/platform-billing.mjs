import { readFile } from "node:fs/promises";

const mode = process.argv[2] ?? "run";
if (mode === "dispatch") {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !token) {
    throw new Error("GitHub workflow context is required.");
  }
  const response = await fetch(
    `https://api.github.com/repos/${repository}/actions/workflows/platform-billing.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref: "dev" }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok)
    throw new Error(`Billing dispatch failed (${response.status}).`);
  console.info("Platform billing dispatched to dev.");
} else if (mode === "run") {
  const manifest = JSON.parse(
    await readFile(
      new URL("../infra/deploy/staging.json", import.meta.url),
      "utf8",
    ),
  );
  const origin = new URL(
    process.env.PLATFORM_BILLING_APP_ORIGIN ?? manifest.origin,
  );
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("An HTTPS application origin is required.");
  }
  const secret = process.env.PLATFORM_BILLING_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32)
    throw new Error("PLATFORM_BILLING_SECRET is required.");
  const response = await fetch(
    new URL("/api/internal/platform/billing", origin),
    {
      headers: { Authorization: `Bearer ${secret}` },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(290_000),
    },
  );
  if (!response.ok)
    throw new Error(`Platform billing failed (${response.status}).`);
  const result = await response.json();
  const counts = Object.entries(result);
  if (
    counts.length === 0 ||
    counts.some(([, value]) => !Number.isSafeInteger(value) || value < 0)
  ) {
    throw new Error("Platform billing did not confirm its counts.");
  }
  console.info(
    `Platform billing: ${counts.map(([name, value]) => `${name}=${value}`).join(", ")}.`,
  );
} else {
  throw new Error("Unknown billing operation.");
}
