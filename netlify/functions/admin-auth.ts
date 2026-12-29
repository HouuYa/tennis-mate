import { SignJWT } from "jose";

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// 관리자 로그인: 맞으면 4시간짜리 토큰을 준다. 토큰은 수정·삭제할 때마다 admin-ops가 확인한다
export default async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });

  const envId = process.env.ADMIN_ID;
  const envPassword = process.env.ADMIN_PASSWORD;
  const jwtSecret = process.env.ADMIN_JWT_SECRET;
  if (!envId || !envPassword || !jwtSecret) {
    console.error("Admin env vars not configured (ADMIN_ID, ADMIN_PASSWORD, ADMIN_JWT_SECRET)");
    return json(500, { error: "서버 설정이 끝나지 않았습니다. 관리자 값을 확인해 주세요." });
  }

  const { adminId, adminPassword } = await request.json().catch(() => ({}));
  if (adminId !== envId || adminPassword !== envPassword) {
    return json(401, { error: "ID 또는 비밀번호가 맞지 않습니다." });
  }

  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("4h")
    .sign(new TextEncoder().encode(jwtSecret));
  return json(200, { token });
};

export const config = {
  path: "/api/admin-auth",
  // 비밀번호를 계속 넣어 보지 못하게 막는다: 한 곳에서 3분에 10번까지 (Netlify가 429로 답한다)
  rateLimit: { windowLimit: 10, windowSize: 180, aggregateBy: ["ip", "domain"] },
};
