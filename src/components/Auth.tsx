import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { go, type Props, type User } from "../types";
import { Brand } from "./Brand";

let invite = /^#invite=([a-zA-Z0-9_-]{32})$/.exec(location.hash)?.[1] ?? "";
if (invite) history.replaceState(null, "", location.pathname);

export function Login({ act, say }: Pick<Props, "act" | "say">) {
  const [claim, C] = useState(!!invite),
    [busy, B] = useState(false);
  return (
    <div className="login">
      <form
        key={String(claim)}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const data = Object.fromEntries(f);
          if (claim && data.password !== data.repeat)
            return say("两次输入的密码不一致");
          B(true);
          const ok = await act(claim ? "claim" : "login", {
            secret: data.secret,
            login: data.login,
            password: data.password,
            remember: f.has("remember"),
          });
          if (ok) {
            invite = "";
            if (claim) go("desk");
          } else B(false);
        }}
      >
        <Brand />
        <small>PRIVATE CORRESPONDENCE</small>
        <h2>{claim ? "收下邀请" : "回到书桌"}</h2>
        {claim && (
          <>
            <p>凭一次性邀请，设置自己的账号和密码。</p>
            <input
              required
              defaultValue={invite}
              autoComplete="off"
              aria-label="邀请码"
              name="secret"
              type="password"
              placeholder="一次性邀请码"
            />
          </>
        )}
        <input
          required
          name="login"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="username"
          aria-label="账号"
          placeholder={claim ? "自选账号名或邮箱" : "账号名或邮箱"}
          minLength={2}
          maxLength={80}
        />
        {claim && <p>邮箱仅作账号名，无需验证码。请另设密码，别用邮箱密码。</p>}
        <input
          type="password"
          autoComplete={claim ? "new-password" : "current-password"}
          required
          name="password"
          aria-label="密码"
          placeholder={claim ? "设置密码，至少 8 个字符" : "密码"}
          minLength={claim ? 8 : 1}
          maxLength={256}
        />
        {claim && (
          <input
            type="password"
            autoComplete="new-password"
            required
            name="repeat"
            aria-label="确认密码"
            placeholder="再次输入密码"
            maxLength={256}
          />
        )}
        <label>
          <input name="remember" type="checkbox" />
          在这台私人设备保持登录 90 天
        </label>
        <button type="submit" disabled={busy} className="primary">
          {busy ? "请稍候…" : claim ? "开通信箱" : "进入书桌"}
          <ArrowRight />
        </button>
        <button type="button" disabled={busy} onClick={() => C(!claim)}>
          {claim ? "已有账号，返回登录" : "首次使用，凭邀请开通"}
        </button>
        {!claim && (
          <details>
            <summary>忘记密码？</summary>
            <p>
              联系站点管理员，为你的信箱重发邀请。重置会退出所有设备，保留已往书信。
            </p>
          </details>
        )}
      </form>
    </div>
  );
}

export function PasswordSettings({
  user,
  act,
  say,
}: { user: User } & Pick<Props, "act" | "say">) {
  const [busy, B] = useState(false);
  return (
    <details className="change">
      <summary>修改密码 · {user.login}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (f.get("password") !== f.get("repeat"))
            return say("两次输入的密码不一致");
          B(true);
          if (
            await act(
              "password",
              { password: f.get("password"), current: f.get("current") },
              "密码已修改，请重新登录",
            )
          )
            go("desk");
          else B(false);
        }}
      >
        <input
          type="text"
          hidden
          autoComplete="username"
          name="login"
          readOnly
          value={user.login}
        />
        <input
          aria-label="当前密码"
          required
          type="password"
          autoComplete="current-password"
          name="current"
          placeholder="当前密码"
        />
        <input
          aria-label="新密码"
          minLength={8}
          maxLength={256}
          required
          type="password"
          autoComplete="new-password"
          name="password"
          placeholder="新密码，至少 8 个字符"
        />
        <input
          aria-label="确认新密码"
          maxLength={256}
          required
          type="password"
          autoComplete="new-password"
          name="repeat"
          placeholder="再次输入新密码"
        />
        <p>修改后，所有设备都需要重新登录。</p>
        <button disabled={busy} className="primary">
          确认修改密码
        </button>
      </form>
    </details>
  );
}
