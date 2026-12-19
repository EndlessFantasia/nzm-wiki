import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Account } from "@/lib/records/local";
import type { Match } from "@/lib/records/model";
import { failures, QueryError, type Prefetch } from "@/lib/records/query";
import { BACKFILL_BATCH, needsTeamDetail, queryDetails } from "@/lib/records/sync";

type Attempts = { session: Account["sync"]; missing: Set<string>; error: string };

export function useDetailQueue(
  account: Account | undefined,
  enabled: boolean,
  syncError: string,
  history: boolean,
  dialog: Match | undefined,
  save: (matches: Match[], source: Account) => Promise<boolean>,
) {
  // 历史页只登记当前页的房间号。换账号或刷新成功后，允许重试上次查不到的对局。
  const [visible, setVisible] = useState("");
  const [attempts, setAttempts] = useState<Attempts>();
  const [manual, setManual] = useState<Match>();
  const session = account?.sync;
  const attempted = attempts?.session === session ? attempts : undefined;
  const matches = account?.matches;
  const single = manual && manual === dialog ? manual : undefined;
  const rooms = history && enabled && !syncError ? visible : "";
  const pending = useMemo(() => {
    if (!enabled || !session || !matches || attempted?.error || syncError) return [];
    if (single) return [single];
    if (!rooms) return [];
    const byId = new Map(matches.map(m => [m.roomId, m]));
    return rooms.split(",").flatMap(id => {
      const m = byId.get(id);
      return m && needsTeamDetail(m) && !attempted?.missing.has(id) ? [m] : [];
    });
  }, [enabled, session, matches, rooms, attempted, single, syncError]);

  const finish = useEffectEvent(async (
    source: Account, result: Awaited<ReturnType<typeof queryDetails>>, signal: AbortSignal,
  ) => {
    const missing = new Set(attempted?.missing);
    for (const id of result.updates.keys()) missing.delete(id);
    for (const id of result.missing) missing.add(id);
    let error = result.error;
    if (result.updates.size) {
      const next = source.matches.map(m => {
        const detail = result.updates.get(m.roomId);
        return detail ? { ...m, detail } : m;
      });
      if (!await save(next, source)) error = "本轮详情未保存，请稍后重试。";
    }
    if (!signal.aborted) {
      setManual(undefined);
      setAttempts({ session, missing, error });
    }
  });

  const run = useEffectEvent(async (signal: AbortSignal) => {
    if (!account || !pending.length) return;
    // 打开详情不会中断当前批次。下轮先查正在看的这一局。
    const batch = pending.slice(0, BACKFILL_BATCH);
    if (dialog && pending.includes(dialog) && !batch.includes(dialog)) batch[batch.length - 1] = dialog;
    try {
      const result = await queryDetails(account, batch, signal);
      if (!signal.aborted) await finish(account, result, signal);
    } catch (err) {
      if (!signal.aborted) setAttempts({
        session, missing: attempted?.missing ?? new Set(),
        error: err instanceof QueryError ? err.message : "查询详情失败，请稍后重试。",
      });
    }
  });

  useEffect(() => {
    if (!pending.length) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void run(controller.signal), single ? 0 : 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pending, single, account?.vault]);

  const missing = attempted?.missing;
  return {
    setVisible,
    // 同步时已查过的局不重复请求。错误只保留在本次页面会话里。
    start: (session: Account["sync"], prefetch?: Prefetch) => {
      setManual(undefined);
      setAttempts({ session, missing: new Set(prefetch?.missing), error: prefetch?.error ? failures[prefetch.error] : "" });
    },
    remaining: pending.length,
    unavailable: rooms ? rooms.split(",").filter(id => missing?.has(id)).length : 0,
    error: enabled && !syncError ? attempted?.error ?? "" : "",
    syncError,
    retry: () => setAttempts(undefined),
    waiting: !!dialog && pending.includes(dialog),
    missed: !!dialog && missing?.has(dialog.roomId),
    load: (match: Match) => {
      if (attempted?.error) setAttempts({ ...attempted, error: "" });
      setManual(match);
    },
    cancel: single ? () => setManual(undefined) : undefined,
  };
}

export type DetailQueue = ReturnType<typeof useDetailQueue>;
