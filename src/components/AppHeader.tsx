import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

export function AppHeader() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 glass-panel">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="size-7 rounded-md" style={{ background: "var(--gradient-brand)" }} />
          <span className="font-serif text-xl font-semibold tracking-tight text-primary">Equity Pulse</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          {user && <Link to="/discover" activeProps={{ className: "text-primary" }}>Discover</Link>}
          {user && <Link to="/matches" activeProps={{ className: "text-primary" }}>Matches</Link>}
          {user && role === "founder" && <Link to="/dashboard" activeProps={{ className: "text-primary" }}>Dashboard</Link>}
        </nav>
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <span className="hidden sm:inline text-xs uppercase tracking-widest text-muted-foreground">{role ?? "—"}</span>
              <Button variant="ghost" size="sm" onClick={async () => { await signOut(); navigate({ to: "/" }); }}>Sign out</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild><Link to="/login">Sign in</Link></Button>
              <Button size="sm" asChild><Link to="/login">Get started</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
