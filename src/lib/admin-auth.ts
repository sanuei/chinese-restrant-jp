/** 后台 API 只认 ADMIN_SECRET（采集脚本、GitHub Actions 和 /admin 页面都用它） */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;

  const encoder = new TextEncoder();
  const [expected, actual] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(`Bearer ${secret}`)),
    crypto.subtle.digest("SHA-256", encoder.encode(req.headers.get("authorization") || "")),
  ]);
  const a = new Uint8Array(expected);
  const b = new Uint8Array(actual);
  return a.every((byte, index) => byte === b[index]);
}
