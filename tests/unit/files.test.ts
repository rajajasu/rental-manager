import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let files: typeof import("@/lib/files");

beforeAll(async () => {
  process.env.FILE_SIGNING_SECRET = "test-secret-at-least-16-chars";
  files = await import("@/lib/files");
});

describe("signed file links", () => {
  const path = "receipts/11111111-0000-4000-8000-000000000001/abc-receipt.pdf";
  const tokenOf = (url: string) => decodeURIComponent(url.split("t=")[1]);

  it("accepts a fresh link", () => {
    const now = Date.now();
    expect(files.verifyToken(tokenOf(files.signedUrl(path, now)), now + 60_000)).toBe(path);
  });

  it("rejects an expired link", () => {
    const now = Date.now();
    const token = tokenOf(files.signedUrl(path, now));
    expect(files.verifyToken(token, now + 6 * 60_000)).toBeNull();
  });

  it("rejects a link whose path was changed", () => {
    const now = Date.now();
    const [, sig] = tokenOf(files.signedUrl(path, now)).split(".");
    const forged = Buffer.from(JSON.stringify({ p: "receipts/other.pdf", e: 9999999999 })).toString("base64url");
    expect(files.verifyToken(`${forged}.${sig}`, now)).toBeNull();
  });
});

describe("upload checks", () => {
  it("allows photos, PDFs, Word and Excel files up to 10 MB", () => {
    const ok = new File(["x"], "a.pdf", { type: "application/pdf" });
    const excel = new File(["x"], "lease.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const wrongType = new File(["x"], "a.txt", { type: "text/plain" });
    expect(files.checkUpload(ok)).toBeNull();
    expect(files.checkUpload(excel)).toBeNull();
    expect(files.checkUpload(wrongType)).toMatch(/Only JPG/);
    expect(files.checkUpload(null)).toMatch(/Choose a file/);
  });
});
