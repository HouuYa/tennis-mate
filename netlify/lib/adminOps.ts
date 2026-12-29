import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminOp =
  | { type: "rename"; playerId: string; newName: string }
  | { type: "delete-player"; playerId: string }
  | { type: "merge"; keepId: string; removeId: string }
  | { type: "edit-location"; sessionId: string; newLocation: string }
  | { type: "delete-session"; sessionId: string }
  | { type: "edit-score"; matchId: string; newScoreA: number; newScoreB: number }
  | { type: "delete-match"; matchId: string }
  | { type: "restore"; backup: AdminBackup };

export type AdminBackup = Record<"players" | "sessions" | "session_players" | "matches", Record<string, unknown>[]>;

// 다른 표가 가리키는 표부터 넣는다
const RESTORE_ORDER = [["players", "id"], ["sessions", "id"], ["session_players", "session_id,player_id"], ["matches", "id"]] as const;

// 실패하거나 바뀐 행이 없으면 에러를 던져 화면에 알린다
async function mustAffect(query: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("대상을 찾을 수 없습니다");
}

const isScore = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;

export async function runAdminOp(db: SupabaseClient, op: AdminOp): Promise<void> {
  switch (op.type) {
    case "rename": {
      const name = typeof op.newName === "string" ? op.newName.trim() : "";
      if (!name) throw new Error("이름이 비어 있습니다");
      return mustAffect(db.from("players").update({ name }).eq("id", op.playerId).select());
    }
    // session_players는 players/sessions 삭제 시 CASCADE로 함께 삭제됨
    case "delete-player":
      return mustAffect(db.from("players").delete().eq("id", op.playerId).select());
    case "delete-session":
      return mustAffect(db.from("sessions").delete().eq("id", op.sessionId).select());
    case "delete-match":
      return mustAffect(db.from("matches").delete().eq("id", op.matchId).select());
    case "edit-location":
      return mustAffect(db.from("sessions").update({ location: op.newLocation || null }).eq("id", op.sessionId).select());
    case "edit-score":
      if (!isScore(op.newScoreA) || !isScore(op.newScoreB)) throw new Error("점수가 올바르지 않습니다");
      return mustAffect(
        db.from("matches").update({ score_a: op.newScoreA, score_b: op.newScoreB }).eq("id", op.matchId).select()
      );
    case "merge": {
      const { keepId, removeId } = op;
      if (!keepId || !removeId || keepId === removeId) throw new Error("병합할 선수가 올바르지 않습니다");
      // 남길 선수가 없으면 기록이 없는 선수를 가리키게 되므로 먼저 확인
      await mustAffect(db.from("players").select("id").eq("id", keepId));

      const { data: matches, error } = await db.from("matches").select("id, team_a, team_b");
      if (error) throw new Error(error.message);

      const swap = (id: string) => (id === removeId ? keepId : id);
      const affected = (matches ?? [])
        .map((m) => ({ id: m.id, ids: [m.team_a.player1Id, m.team_a.player2Id, m.team_b.player1Id, m.team_b.player2Id] }))
        .filter((m) => m.ids.includes(removeId));
      if (affected.some((m) => m.ids.includes(keepId))) {
        throw new Error("두 선수가 같은 경기에 나온 기록이 있어 병합할 수 없습니다");
      }
      for (const { id, ids } of affected) {
        await mustAffect(
          db.from("matches").update({
            team_a: { player1Id: swap(ids[0]), player2Id: swap(ids[1]) },
            team_b: { player1Id: swap(ids[2]), player2Id: swap(ids[3]) },
          }).eq("id", id).select()
        );
      }

      // 선수를 지우면 모임 참가 기록도 CASCADE로 지워지므로 먼저 옮긴다
      const { data: roster, error: rosterError } = await db.from("session_players").select("session_id").eq("player_id", removeId);
      if (rosterError) throw new Error(rosterError.message);
      if (roster?.length) {
        const { error: moveError } = await db.from("session_players").upsert(
          roster.map((r) => ({ session_id: r.session_id, player_id: keepId })),
          { onConflict: "session_id,player_id", ignoreDuplicates: true }
        );
        if (moveError) throw new Error(moveError.message);
      }
      return mustAffect(db.from("players").delete().eq("id", removeId).select());
    }
    // 백업한 때의 내용으로 되돌린다. 그 뒤에 새로 생긴 행은 건드리지 않는다
    case "restore": {
      if (RESTORE_ORDER.some(([table]) => !Array.isArray(op.backup?.[table]))) throw new Error("관리자 화면에서 만든 백업 파일이 아닙니다");
      for (const [table, key] of RESTORE_ORDER) {
        const rows = op.backup[table];
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { onConflict: key });
          if (error) throw new Error(error.message);
        }
      }
      return;
    }
    default:
      throw new Error("알 수 없는 작업입니다");
  }
}
