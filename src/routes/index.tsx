import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Equity Pulse — Institutional matching for early-stage capital" },
      { name: "description", content: "A discreet deal-room where founders signal growth and investors verify metrics through double-blind discovery." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user && !role) navigate({ to: "/onboarding" });
  }, [loading, user, role, navigate]);

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-6 py-20 md:py-28">
        <section className="max-w-3xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full glass-card px-3 py-1 text-xs font-medium uppercase tracking-widest text-muted-foreground">
            <span className="size-1.5 rounded-full bg-success animate-pulse" /> Closed network · By invitation
          </p>
          <h1 className="font-serif text-5xl md:text-6xl font-semibold tracking-tight text-balance text-primary">
            Institutional-grade matching for early-stage capital.
          </h1>
          <p className="mt-6 text-lg text-muted-foreground text-pretty max-w-2xl">
            A discreet deal-room where founders signal growth and investors verify metrics through
            double-blind discovery and tiered pitch access.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link to={user ? "/discover" : "/login"}>{user ? "Open discovery feed" : "Request access"}</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link to="/discover">Browse rounds</Link>
            </Button>
          </div>
        </section>

        <section className="mt-24 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            { t: "Tiered pitch access", d: "Public, investor-only, and NDA-protected videos with stream-guard watermarking on every view." },
            { t: "Double opt-in matches", d: "No one knows you're interested until they are too. Mutual interest unlocks a secure channel." },
            { t: "Anti-ghosting metrics", d: "Founders see why investors passed — aggregated and masked until five unique viewers." },
          ].map((f) => (
            <div key={f.t} className="glass-card rounded-2xl p-6">
              <h3 className="font-serif text-xl text-primary">{f.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.d}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
