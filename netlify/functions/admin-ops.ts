import { createClient } from "@supabase/supabase-js";
import { jwtVerify } from "jose";
import { runAdminOp } from "../lib/adminOps";

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// 관리자 수정·삭제: JWT를 확인한 뒤 Secret 키로 처리 (Secret 키는 RLS를 우회하므로 서버에서만 사용)
export default async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });

  const jwtSecret = process.env.ADMIN_JWT_SECRET;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!jwtSecret || !supabaseUrl || !secretKey) {
    console.error("Missing env vars (ADMIN_JWT_SECRET, VITE_SUPABASE_URL, SUPABASE_SECRET_KEY)");
    return json(500, { error: "Server configuration error" });
  }

  try {
    const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
    const { payload } = await jwtVerify(token, new TextEncoder().encode(jwtSecret), { algorithms: ["HS256"] });
    if (payload.role !== "admin") throw new Error("not admin");
  } catch {
    return json(401, { error: "로그인이 만료되었습니다. 다시 로그인하세요." });
  }

  try {
    const db = createClient(supabaseUrl, secretKey, { auth: { persistSession: false } });
    await runAdminOp(db, await request.json());
    return json(200, { ok: true });
  } catch (error) {
    console.error("Admin op failed:", error);
    return json(400, { error: error instanceof Error ? error.message : "Invalid request" });
  }
};

export const config = {
  path: "/api/admin-ops",
};
