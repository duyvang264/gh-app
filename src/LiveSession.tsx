import { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorResponse, type User } from "oidc-client-ts";
import { App } from "./App";
import { Button } from "./components/ui/Button";
import { manager, mrnSystem, sessionFrom } from "./identity";
import type { Session } from "./rest";

const authority = import.meta.env.VITE_OIDC_ISSUER;
const oidc = authority ? manager(authority) : undefined;
const callback = "/oidc/callback";
const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("gh.session")
    : undefined;
const initial = new URL(location.href);
const returning = initial.pathname === callback;
const redirect = returning ? initial.href : "";
if (returning) history.replaceState(null, "", "/");
const patientPath = /^\/patients(?:\/(?:new|[a-f0-9-]{36})(?:\/edit)?)?$/;
function destination(state: unknown) {
  const path = (state as { path?: unknown } | undefined)?.path;
  return typeof path === "string" && patientPath.test(path)
    ? path
    : "/patients";
}

export function LiveSession() {
  const [session, setSession] = useState<Session>();
  const [status, setStatus] = useState<
    "loading" | "login" | "expired" | "denied" | "error"
  >("loading");
  const navigate = useNavigate();
  const target = useRef(destination({ path: initial.pathname }));
  const { pathname } = useLocation();
  const invalidate = useRef<(message: typeof status, notify: boolean) => void>(
    () => {},
  );

  useEffect(() => {
    if (!oidc) {
      setStatus("error");
      return;
    }
    const client = oidc;
    let closed = false;
    let current: Session | undefined;
    let refreshing = false;
    const clear = (message: typeof status, notify = false) => {
      current = undefined;
      setSession(undefined);
      setStatus(message);
      void client.removeUser();
      if (notify) channel?.postMessage("clear");
    };
    invalidate.current = clear;
    const accept = (user: User) => {
      const next = sessionFrom(user, authority);
      mrnSystem(next.tenantId);
      if (
        current &&
        (current.principal !== next.principal ||
          current.tenantId !== next.tenantId)
      ) {
        clear("expired", true);
        return;
      }
      const same =
        current && current.permissions.join() === next.permissions.join();
      if (current && !same) channel?.postMessage("clear");
      current = next;
      if (!same)
        setSession(
          Object.freeze({
            ...next,
            get accessToken() {
              return current?.permissions.join() === next.permissions.join()
                ? current.accessToken
                : "";
            },
          }),
        );
    };
    const renew = async () => {
      if (refreshing || !current) return;
      refreshing = true;
      try {
        const user = await client.getUser();
        if (!user?.refresh_token) throw Error("Refresh unavailable");
        const next = await client.signinSilent();
        if (closed || !current) {
          await client.removeUser();
          return;
        }
        if (!next) throw Error("Refresh failed");
        accept(next);
      } catch {
        if (!closed) clear("expired", true);
      } finally {
        refreshing = false;
      }
    };
    const unsubscribe = [
      client.events.addAccessTokenExpiring(renew),
      client.events.addAccessTokenExpired(() => clear("expired", true)),
    ];
    const onChange = () => clear("login");
    const onHide = () => clear("login");
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    channel?.addEventListener("message", onChange);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    const begin = async () => {
      if (returning && initial.searchParams.has("code")) {
        const user = await client.signinRedirectCallback(redirect);
        if (closed) return;
        accept(user);
        navigate(destination(user.state), { replace: true });
      } else if (returning && initial.searchParams.has("error")) {
        await client.signinRedirectCallback(redirect);
      } else if (!returning && initial.pathname !== "/") {
        await client.signinRedirect({
          prompt: "none",
          nonce: crypto.randomUUID(),
          state: { path: target.current },
        });
      } else setStatus("login");
    };
    void begin().catch((error: unknown) => {
      if (closed) return;
      if (error instanceof ErrorResponse)
        target.current = destination(error.state);
      clear("login");
    });
    return () => {
      closed = true;
      for (const off of unsubscribe) off();
      channel?.removeEventListener("message", onChange);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, [navigate]);

  const logout = async () => {
    invalidate.current("login", true);
    await oidc?.removeUser();
    await oidc?.signoutRedirect();
  };
  const denied = (code: number) => {
    invalidate.current(code === 401 ? "expired" : "denied", true);
  };
  if (session && pathname === "/") return <p role="status">Đang xác thực…</p>;
  if (!session)
    return (
      <main className="mx-auto grid max-w-container-content justify-items-start gap-4 p-6">
        <h1>Gold Health</h1>
        {status === "loading" ? (
          <p role="status">Đang xác thực…</p>
        ) : (
          <>
            <p role="alert">
              {status === "expired"
                ? "Phiên đăng nhập đã hết hạn."
                : status === "denied"
                  ? "Không có quyền truy cập"
                  : status === "error"
                    ? "Chưa cấu hình đăng nhập."
                    : "Vui lòng đăng nhập"}
            </p>
            {oidc && (
              <Button
                onClick={() => {
                  setStatus("loading");
                  void oidc
                    .signinRedirect({
                      prompt: "login",
                      nonce: crypto.randomUUID(),
                      state: { path: target.current },
                    })
                    .catch(() => setStatus("error"));
                }}
              >
                Đăng nhập
              </Button>
            )}
          </>
        )}
      </main>
    );
  return (
    <>
      <header className="mx-auto flex max-w-container-content justify-end px-6 pt-4">
        <Button
          variant="secondary"
          onClick={() => void logout().catch(() => setStatus("error"))}
        >
          Đăng xuất
        </Button>
      </header>
      <App
        session={session}
        issuer={mrnSystem(session.tenantId)}
        onDenied={denied}
      />
    </>
  );
}
