import { z } from "zod";

const author = z.object({
  id: z.uuid(), username: z.string(), nickname: z.string(), role: z.enum(["author", "admin"]),
});
const dashboard = z.object({
  author,
  members: z.array(author.extend({
    enabled: z.number(), lastLogin: z.number().nullable(), sessions: z.number(),
  })).default([]),
  invites: z.array(z.object({ id: z.uuid(), expires: z.number() })).default([]),
  invite: z.string().optional(),
  inviteId: z.uuid().optional(),
  reset: z.string().optional(),
});

export type Dashboard = z.infer<typeof dashboard>;
export type LinkMode = { mode: "register" | "reset"; code: string };
export type Command =
  | ({ action: "checkLink" } & LinkMode)
  | { action: "session" | "logout" | "invite" }
  | { action: "register"; code: string; username: string; nickname: string; password: string; remember: boolean }
  | { action: "login"; username: string; password: string; remember: boolean }
  | { action: "reset"; code: string; password: string }
  | { action: "password"; current: string; password: string }
  | { action: "revoke" | "issueReset" | "signOut"; id: string }
  | { action: "setEnabled"; id: string; enabled: boolean };

const errors: Record<string, string> = {
  credentials: "账号或密码错误，或账号已停用。",
  wrongPassword: "当前密码不正确。",
  invalid: "请检查账号、昵称和密码格式。",
  invalidLink: "链接已失效，请向管理员索取新链接。",
  taken: "这个账号已被使用，请换一个。",
  expired: "登录已失效，请重新登录。",
  limited: "尝试次数过多，请 10 分钟后再试。",
  forbidden: "当前账号没有操作权限。",
  unavailable: "账号状态已改变，请刷新后重试。",
  offline: "暂时无法连接创作者服务，请稍后重试。",
  notFound: "攻略未发布、已下架或无权访问。",
  conflict: "这篇攻略已被更新。请先复制未保存的修改，再返回列表重新打开。",
  invalidBuild: "攻略资料无效，请检查武器、插件和天赋，或刷新页面更新图鉴。",
};

export class StudioError extends Error {
  constructor(readonly code: string) { super(errors[code] ?? errors.offline); }
}

export async function requestWiki(api: "studio" | "builds", command: object, anonymous = false) {
  const { hostname, origin } = window.location;
  const local = hostname === "127.0.0.1" || hostname === "localhost";
  if (!local && origin !== "https://nzm-wiki.com") throw new StudioError("offline");
  const endpoint = (local ? `http://${hostname}:8787` : "") + "/api/" + api;
  const response = await fetch(endpoint, {
    method: "POST", credentials: anonymous ? "omit" : "include", cache: "no-store", redirect: "error",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) throw new StudioError(result.error);
  return result as unknown;
}

export async function send(command: Command): Promise<Dashboard | null> {
  const result = await requestWiki("studio", command);
  if (["logout", "reset", "password", "checkLink"].includes(command.action)) return null;
  return dashboard.parse(result);
}

export function readLink(hash: string): LinkMode | null {
  const match = /^#(invite|reset)=([a-zA-Z0-9_-]{32})$/.exec(hash);
  return match ? { mode: match[1] === "invite" ? "register" : "reset", code: match[2] } : null;
}
