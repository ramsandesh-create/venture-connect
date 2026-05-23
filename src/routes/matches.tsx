import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";

export const Route = createFileRoute("/matches")({
  head: () => ({ meta: [{ title: "Matches — Equity Pulse" }, { name: "description", content: "Your mutual matches and pending signals." }] }),
  component: Matches,
});

function Matches() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [loading, user, navigate]);

  const { data: signals } = useQuery({
    queryKey: ["matches", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("match_signals")
        .select("*")
        .or(`sender_id.eq.${user!.id},receiver_id.eq.${user!.id}`)
        .order("updated_at", { ascending: false });
      return data ?? [];
    },
  });

  const mutual = (signals ?? []).filter(s => s.status === "mutual_interest");
  const incoming = (signals ?? []).filter(s => s.status === "pending" && s.receiver_id === user?.id);
  const outgoing = (signals ?? []).filter(s => s.status === "pending" && s.sender_id === user?.id);

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="font-serif text-4xl text-primary">Matches</h1>
        <p className="mt-2 text-muted-foreground">Mutual interest unlocks secure communication.</p>

        <Section title="Mutual matches" badge={mutual.length} items={mutual} empty="No mutual matches yet." accent />
        <Section title="Incoming interest" badge={incoming.length} items={incoming} empty="No incoming signals." />
        <Section title="Sent" badge={outgoing.length} items={outgoing} empty="You haven't signaled interest yet." muted />
      </main>
    </div>
  );
}

function Section({ title, badge, items, empty, accent, muted }: any) {
  return (
    <section className="mt-10">
      <div className="flex items-center gap-3 mb-4">
        <h2 className="font-serif text-2xl text-primary">{title}</h2>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground">{badge}</span>
      </div>
      {items.length === 0 ? (
        <div className="glass-card rounded-xl p-6 text-sm text-muted-foreground">{empty}</div>
      ) : (
        <div className="space-y-2">
          {items.map((s: any) => (
            <div key={s.id} className={`glass-card rounded-xl p-4 flex items-center justify-between ${muted ? "opacity-70" : ""}`}>
              <div>
                <div className="text-sm font-medium text-primary font-mono">{(s.sender_id === s.receiver_id ? s.sender_id : (s.status === "mutual_interest" ? "Match" : "Signal")).slice(0, 12)}…</div>
                <div className="text-xs text-muted-foreground mt-0.5">{new Date(s.updated_at).toLocaleString()}</div>
              </div>
              <span className={`text-[10px] uppercase tracking-widest font-bold px-2 py-1 rounded ${accent ? "bg-success/15 text-success" : "bg-secondary text-muted-foreground"}`}>
                {s.status.replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
