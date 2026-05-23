import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SECTORS, STAGES } from "@/lib/matching";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding")({
  head: () => ({ meta: [{ title: "Onboarding — Equity Pulse" }, { name: "description", content: "Set up your profile." }] }),
  component: Onboarding,
});

function Onboarding() {
  const { user, role, loading, refreshRole } = useAuth();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<"founder" | "investor" | null>(null);
  const [busy, setBusy] = useState(false);

  // Founder fields
  const [companyName, setCompanyName] = useState("");
  const [tagline, setTagline] = useState("");
  const [sector, setSector] = useState(SECTORS[0]);
  const [stage, setStage] = useState(STAGES[1]);
  const [askAmount, setAskAmount] = useState("1000000");
  const [location, setLocation] = useState("");

  // Investor fields
  const [firmName, setFirmName] = useState("");
  const [bio, setBio] = useState("");
  const [ticketMin, setTicketMin] = useState("100000");
  const [ticketMax, setTicketMax] = useState("2000000");
  const [stagesFocus, setStagesFocus] = useState<string[]>(["Seed"]);
  const [sectorsFocus, setSectorsFocus] = useState<string[]>(["FinTech"]);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
    if (!loading && user && role) navigate({ to: "/discover" });
  }, [loading, user, role, navigate]);

  const submit = async () => {
    if (!user || !chosen) return;
    setBusy(true);
    try {
      const { error: rErr } = await supabase.from("user_roles").insert({ user_id: user.id, role: chosen });
      if (rErr) throw rErr;

      if (chosen === "founder") {
        const { error } = await supabase.from("founder_profiles").insert({
          user_id: user.id,
          company_name: companyName,
          tagline,
          sector,
          stage,
          ask_amount: Number(askAmount) || 0,
          location,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("investor_profiles").insert({
          user_id: user.id,
          firm_name: firmName,
          bio,
          ticket_size_min: Number(ticketMin) || 0,
          ticket_size_max: Number(ticketMax) || 0,
          stages_focus: stagesFocus,
          sectors_focus: sectorsFocus,
        });
        if (error) throw error;
      }
      await refreshRole();
      toast.success("Welcome to Equity Pulse");
      navigate({ to: "/discover" });
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save profile");
    } finally {
      setBusy(false);
    }
  };

  const toggleArr = (arr: string[], v: string, set: (a: string[]) => void) => {
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="font-serif text-4xl text-primary">Set up your profile</h1>
        <p className="mt-2 text-muted-foreground">Tell us how you'll use Equity Pulse.</p>

        {!chosen ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {(["founder", "investor"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setChosen(r)}
                className="glass-card rounded-2xl p-6 text-left hover:shadow-elevated transition-shadow"
              >
                <h3 className="font-serif text-2xl text-primary capitalize">{r}</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {r === "founder"
                    ? "Post pitch videos, control access tiers, see structured feedback."
                    : "Discover founders, signal interest privately, give structured feedback."}
                </p>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-8 glass-card rounded-2xl p-6 space-y-4">
            <button onClick={() => setChosen(null)} className="text-xs text-muted-foreground hover:text-primary">← Change role</button>

            {chosen === "founder" ? (
              <>
                <div><Label>Company name</Label><Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="mt-1" required /></div>
                <div><Label>Tagline</Label><Input value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Sector</Label>
                    <select className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={sector} onChange={(e) => setSector(e.target.value)}>
                      {SECTORS.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div><Label>Stage</Label>
                    <select className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={stage} onChange={(e) => setStage(e.target.value)}>
                      {STAGES.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Ask amount (USD)</Label><Input type="number" value={askAmount} onChange={(e) => setAskAmount(e.target.value)} className="mt-1" /></div>
                  <div><Label>Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} className="mt-1" /></div>
                </div>
              </>
            ) : (
              <>
                <div><Label>Firm name</Label><Input value={firmName} onChange={(e) => setFirmName(e.target.value)} className="mt-1" required /></div>
                <div><Label>Bio</Label><Textarea value={bio} onChange={(e) => setBio(e.target.value)} className="mt-1" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Ticket min (USD)</Label><Input type="number" value={ticketMin} onChange={(e) => setTicketMin(e.target.value)} className="mt-1" /></div>
                  <div><Label>Ticket max (USD)</Label><Input type="number" value={ticketMax} onChange={(e) => setTicketMax(e.target.value)} className="mt-1" /></div>
                </div>
                <div>
                  <Label>Stages focus</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {STAGES.map(s => (
                      <button key={s} type="button" onClick={() => toggleArr(stagesFocus, s, setStagesFocus)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${stagesFocus.includes(s) ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-secondary-foreground border-border"}`}>{s}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>Sectors focus</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {SECTORS.map(s => (
                      <button key={s} type="button" onClick={() => toggleArr(sectorsFocus, s, setSectorsFocus)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${sectorsFocus.includes(s) ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-secondary-foreground border-border"}`}>{s}</button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <Button onClick={submit} disabled={busy} className="w-full" size="lg">
              {busy ? "Saving..." : "Complete setup"}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
