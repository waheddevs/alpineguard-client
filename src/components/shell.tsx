"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  LayoutDashboard,
  LogOut,
  Menu,
  MountainSnow,
  Radio,
  ShieldCheck,
  TriangleAlert,
  Video,
  X,
} from "lucide-react";
import { useState } from "react";
import { api, MOCK_MODE } from "@/lib/api/client";
import { useIncidentEvents } from "@/lib/api/hooks";
import { ErrorState, Loading } from "./ui";
import { createContext, useContext } from "react";
import type { User } from "@/lib/api/schemas";
const AuthContext = createContext<User | null>(null);
export const useUser = () => useContext(AuthContext);
const links = [
  { href: "/overview", label: "Resort Overview", icon: LayoutDashboard },
  { href: "/monitoring", label: "Live Monitoring", icon: Video },
  { href: "/incidents", label: "Incident Center", icon: TriangleAlert },
];
function ConnectedShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  const pathname = usePathname(),
    router = useRouter(),
    client = useQueryClient();
  const [menu, setMenu] = useState(false),
    [logoutError, setLogoutError] = useState("");
  const { connection, announcement } = useIncidentEvents();
  const current = links.find((l) => l.href === pathname);
  async function logout() {
    try {
      await api.logout();
      client.clear();
      router.replace("/login");
    } catch (e) {
      setLogoutError((e as Error).message);
    }
  }
  return (
    <AuthContext.Provider value={user}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="app-shell">
        {menu && (
          <button
            className="nav-scrim"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          />
        )}
        <aside
          className={`sidebar ${menu ? "is-open" : ""}`}
          aria-label="Main navigation"
          onKeyDown={(event) => {
            if (event.key === "Escape") setMenu(false);
          }}
        >
          <Link
            href="/overview"
            className="brand"
            onClick={() => setMenu(false)}
          >
            <span className="brand-symbol">
              <MountainSnow size={25} />
            </span>
            <span>
              ALPINE<span className="brand-light">GUARD</span>
              <small>MOUNTAIN SAFETY PLATFORM</small>
            </span>
          </Link>
          <div className="resort-card">
            <span className="resort-symbol">
              <MountainSnow size={20} />
            </span>
            <div>
              <strong>Alpine Resort</strong>
              <small>Operations workspace</small>
            </div>
          </div>
          <p className="nav-label">WORKSPACE</p>
          <nav>
            {links.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={`nav-link ${pathname === href ? "active" : ""}`}
                aria-current={pathname === href ? "page" : undefined}
                onClick={() => setMenu(false)}
              >
                <Icon size={19} />
                {label}
              </Link>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="system-box">
              <ShieldCheck size={19} />
              <div>
                <strong>
                  {MOCK_MODE ? "Demo environment" : "Backend authoritative"}
                </strong>
                <p>
                  {MOCK_MODE
                    ? "Simulated data · no patrol contact"
                    : "Secure operator workspace"}
                </p>
              </div>
            </div>
            <div className="user-card">
              <div className="avatar">
                {user.displayName
                  .split(" ")
                  .map((x) => x[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <div>
                <strong>{user.displayName}</strong>
                <small>
                  {user.role === "OPERATOR"
                    ? "Resort operator"
                    : "Read-only viewer"}
                </small>
              </div>
              <button
                className="icon-button"
                aria-label="Sign out"
                onClick={logout}
              >
                <LogOut size={17} />
              </button>
            </div>
            {logoutError && <p role="alert">{logoutError}</p>}
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-button menu-toggle"
                aria-label={menu ? "Close navigation" : "Open navigation"}
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X size={20} /> : <Menu size={20} />}
              </button>
              <MountainSnow size={17} />
              <span>Workspace</span>
              <span className="separator">/</span>
              <strong>{current?.label || "Dashboard"}</strong>
            </div>
            <div className="connection">
              <span
                className={`connection-dot ${connection.includes("Connected") || connection.includes("connected") ? "" : "warning"}`}
              />
              {connection}
              <Activity size={15} />
            </div>
          </header>
          {MOCK_MODE && (
            <div className="demo-banner">
              <Radio size={13} />
              <strong>DEMO MODE</strong>
              <span>
                Simulated incidents and analytics. No real patrol is contacted.
              </span>
            </div>
          )}
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <footer className="footer">
            <span>
              Alpine Guard <span className="muted">/</span> Mountain safety, in
              focus.
            </span>
            <span>All event times in UTC</span>
          </footer>
        </div>
      </div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </AuthContext.Provider>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api.me(signal),
    retry: false,
  });
  if (me.isPending) return <Loading label="Checking your session…" />;
  if (me.error)
    return <ErrorState error={me.error} retry={() => void me.refetch()} />;
  return <ConnectedShell user={me.data.user}>{children}</ConnectedShell>;
}
