import type { AdminOp } from '../netlify/lib/adminOps';

const AUTH_TOKEN_KEY = "tennis-mate-admin-token";

export async function adminLogin(
  adminId: string,
  adminPassword: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch("/api/admin-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId, adminPassword }),
    });
    if (response.status === 429) return { success: false, error: "로그인을 여러 번 시도했습니다. 3분 뒤에 다시 시도해 주세요." };

    const data = await response.json();
    if (!response.ok) return { success: false, error: data.error };
    sessionStorage.setItem(AUTH_TOKEN_KEY, data.token);
    return { success: true };
  } catch (error) {
    console.error("Admin login error:", error);
    return { success: false, error: "연결하지 못했습니다. 인터넷 연결을 확인해 주세요." };
  }
}

/** 로그인한 지 4시간이 지나지 않았는지. 화면을 정할 때만 쓰고, 실제 권한은 수정할 때마다 서버가 확인한다 */
export function isAdminLoggedIn(): boolean {
  try {
    const payload = (sessionStorage.getItem(AUTH_TOKEN_KEY) ?? "").split(".")[1];
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function adminLogout(): void {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
}

// 관리자 수정·삭제를 서버(Netlify Function)에서 실행. 실패하면 에러를 던진다
export async function runAdminOp(op: AdminOp): Promise<void> {
  const response = await fetch("/api/admin-ops", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sessionStorage.getItem(AUTH_TOKEN_KEY) ?? ""}`,
    },
    body: JSON.stringify(op),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
}
