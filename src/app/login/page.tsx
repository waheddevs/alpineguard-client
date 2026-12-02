"use client";
import { Suspense, useState, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { MountainSnow, ShieldCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, MOCK_MODE } from "@/lib/api/client";
import { safeReturnPath } from "@/lib/api/filters";
import { Loading } from "@/components/ui";
const subscribeHydration = () => () => {};
function Login() {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const search = useSearchParams(),
    router = useRouter(),
    client = useQueryClient();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await api.login(
        String(data.get("username")),
        String(data.get("password")),
      );
      client.clear();
      client.setQueryData(["me"], result);
      router.replace(safeReturnPath(search.get("returnTo")));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-intro">
        <div className="brand">
          <span className="brand-symbol">
            <MountainSnow size={30} />
          </span>
          <span>
            ALPINE<span className="brand-light">GUARD</span>
          </span>
        </div>
        <div>
          <p className="eyebrow">MOUNTAIN SAFETY, IN FOCUS</p>
          <h1>
            A clearer view.
            <br />A faster response.
          </h1>
          <p>
            One workspace for the people
            <br />
            who keep the mountain moving.
          </p>
        </div>
        <span className="login-foot">
          <ShieldCheck size={18} /> Built for resort operations
        </span>
      </div>
      <div className="login-panel">
        <form method="post" onSubmit={submit} className="login-form">
          <p className="eyebrow">OPERATIONS WORKSPACE</p>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your mountain safety dashboard.</p>
          {MOCK_MODE && (
            <div className="demo-help">
              <strong>Demo environment</strong>
              <p>
                Username: <code>operator</code> or <code>viewer</code>
                <br />
                Password: <code>demo</code>
              </p>
              <small>Demo accounts are stored only in this browser.</small>
            </div>
          )}
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              required
              autoFocus
              placeholder="Your username"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter your password"
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="button primary"
            type="submit"
            disabled={pending || !hydrated}
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
          <p className="login-note">Authorized resort personnel only.</p>
        </form>
      </div>
    </div>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Login />
    </Suspense>
  );
}
