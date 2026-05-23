import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { calculateMatchScore } from "@/lib/matching";
import { sendInterest, requestVideoStream, submitFeedback } from "@/lib/platform.functions";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";

export const Route = createFileRoute("/discover")({
  head: () => ({ meta: [{ title: "Discovery — Equity Pulse" }, { name: "description", content: "Browse active rounds." }] }),
  component: Discover,
});

const FEEDBACK_TAGS = ["Strong traction", "Valuation mismatch", "Team gap", "Tech risk", "Stage mismatch", "Strategic sector", "Wait for more data", "Not investor fit"];

function Discover() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
    if (!loading && user && !role) navigate({ to: "/onboarding" });
  }, [loading, user, role, navigate]);

  const { data: founders } = useQuery({
    queryKey: ["founders"],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("founder_profiles")
        .select("*, pitch_videos(id, title, video_url, access_level, thumbnail_url)")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: myInvestor } = useQuery({
    queryKey: ["my-investor"],
    enabled: !!user && role === "investor",
    queryFn: async () => {
      const { data } = await supabase.from("investor_profiles").select("*").eq("user_id", user!.id).maybeSingle();
      return data;
    },
  });

  const { data: mySignals } = useQuery({
    queryKey: ["my-signals"],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("match_signals").select("*").or(`sender_id.eq.${user!.id},receiver_id.eq.${user!.id}`);
      return data ?? [];
    },
  });

  const signal = useServerFn(sendInterest);
  const stream = useServerFn(requestVideoStream);

  const [openVideo, setOpenVideo] = useState<{ id: string; founderUserId: string; manifestUrl: string; watermark: string } | null>(null);

  const signedSet = new Set((mySignals ?? []).filter(s => s.sender_id === user?.id).map(s => s.receiver_id));
  const mutualSet = new Set((mySignals ?? []).filter(s => s.status === "mutual_interest").map(s => s.sender_id === user?.id ? s.receiver_id : s.sender_id));

  const sorted = (founders ?? []).map(f => {
    let score = 0;
    if (myInvestor) {
      score = calculateMatchScore(
        { stage: f.stage, askAmount: Number(f.ask_amount), sector: f.sector },
        { stagesFocus: myInvestor.stages_focus, ticketSizeMin: Number(myInvestor.ticket_size_min), ticketSizeMax: Number(myInvestor.ticket_size_max), sectorsFocus: myInvestor.sectors_focus },
      );
    }
    return { ...f, _score: score };
  }).sort((a, b) => b._score - a._score);

  const onSignal = async (founderUserId: string) => {
    const r = await signal({ data: { receiverId: founderUserId } });
    if (r.status === "error") toast.error(r.message);
    else if (r.status === "mutual_interest") toast.success("🎉 It's a match! Secure channel unlocked.");
    else toast.success("Interest signaled privately.");
    qc.invalidateQueries({ queryKey: ["my-signals"] });
  };

  const onWatch = async (videoId: string, founderUserId: string) => {
    const r = await stream({ data: { videoId } });
    if (!r.ok) { toast.error(r.reason); return; }
    setOpenVideo({ id: videoId, founderUserId, manifestUrl: r.manifestUrl, watermark: r.watermark });
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-6 py-12">
        <header className="mb-10">
          <h1 className="font-serif text-4xl text-primary">Discovery Feed</h1>
          <p className="mt-2 text-muted-foreground">{(sorted ?? []).length} active rounds {myInvestor && "ranked by your thesis"}.</p>
        </header>

        {sorted.length === 0 && (
          <div className="glass-card rounded-2xl p-12 text-center text-muted-foreground">
            No founders yet. Be the first — create your profile.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {sorted.map((f: any) => {
            const isMutual = mutualSet.has(f.user_id);
            const hasSignaled = signedSet.has(f.user_id);
            const video = f.pitch_videos?.[0];
            return (
              <article key={f.id} className="glass-card rounded-2xl overflow-hidden flex flex-col">
                <div className="relative aspect-video bg-gradient-to-br from-muted to-secondary overflow-hidden">
                  {video ? (
                    <button onClick={() => onWatch(video.id, f.user_id)} className="absolute inset-0 grid place-items-center group">
                      <div className="size-14 rounded-full bg-primary/90 grid place-items-center text-primary-foreground transition-transform group-hover:scale-110">▶</div>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-10">
                        <span className="-rotate-12 font-serif text-3xl text-primary tracking-widest">CONFIDENTIAL</span>
                      </div>
                    </button>
                  ) : (
                    <div className="absolute inset-0 grid place-items-center text-xs uppercase tracking-widest text-muted-foreground">No pitch video yet</div>
                  )}
                  <div className="absolute top-3 left-3 flex gap-2">
                    <span className="rounded bg-brand/95 backdrop-blur px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-foreground">
                      ${(Number(f.ask_amount) / 1_000_000).toFixed(1)}M ask
                    </span>
                    <span className="rounded glass-panel px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{f.sector}</span>
                  </div>
                  {video?.access_level !== "public" && video && (
                    <div className="absolute top-3 right-3">
                      <span className="rounded bg-primary/90 backdrop-blur px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                        {video.access_level === "nda_protected" ? "NDA" : "Investor only"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-serif text-2xl text-primary truncate">{f.company_name}</h3>
                      {f.tagline && <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{f.tagline}</p>}
                    </div>
                    {myInvestor && f._score > 0 && (
                      <div className="shrink-0 text-right">
                        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Match</div>
                        <div className="font-serif text-2xl text-brand">{f._score}</div>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-4 border-t border-border pt-4 text-sm">
                    <div><div className="text-[10px] uppercase tracking-widest text-muted-foreground">Stage</div><div className="font-medium text-primary">{f.stage}</div></div>
                    <div><div className="text-[10px] uppercase tracking-widest text-muted-foreground">Location</div><div className="font-medium text-primary">{f.location ?? "—"}</div></div>
                    <div><div className="text-[10px] uppercase tracking-widest text-muted-foreground">MRR</div><div className="font-medium text-primary">{f.mrr ? `$${Number(f.mrr).toLocaleString()}` : "—"}</div></div>
                  </div>

                  {f.user_id !== user?.id && (
                    <div className="mt-6 flex gap-2">
                      {isMutual ? (
                        <Button className="flex-1" variant="default" disabled>✓ Mutual match</Button>
                      ) : hasSignaled ? (
                        <Button className="flex-1" variant="outline" disabled>Interest sent · awaiting</Button>
                      ) : (
                        <Button className="flex-1" onClick={() => onSignal(f.user_id)}>Signal interest</Button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      <Dialog open={!!openVideo} onOpenChange={(o) => !o && setOpenVideo(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle className="font-serif">Pitch Video</DialogTitle></DialogHeader>
          {openVideo && (
            <div className="space-y-4">
              <div className="relative aspect-video bg-primary rounded-lg overflow-hidden">
                <video src={openVideo.manifestUrl} controls className="w-full h-full" />
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="text-white/30 text-xs font-mono tracking-widest -rotate-12 select-none">{openVideo.watermark}</div>
                </div>
              </div>
              {role === "investor" && <FeedbackForm videoId={openVideo.id} onDone={() => setOpenVideo(null)} />}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FeedbackForm({ videoId, onDone }: { videoId: string; onDone: () => void }) {
  const [tags, setTags] = useState<string[]>([]);
  const [rating, setRating] = useState(70);
  const [busy, setBusy] = useState(false);
  const submit = useServerFn(submitFeedback);

  const toggle = (t: string) => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t]);

  const send = async () => {
    if (tags.length === 0) { toast.error("Pick at least one tag"); return; }
    setBusy(true);
    const r = await submit({ data: { videoId, tags, rating } });
    setBusy(false);
    if (r.ok) { toast.success("Feedback recorded"); onDone(); }
    else toast.error(r.message);
  };

  return (
    <div className="glass-card rounded-xl p-5 space-y-4">
      <h4 className="font-serif text-lg text-primary">Structured feedback</h4>
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Tags</div>
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_TAGS.map(t => (
            <button key={t} onClick={() => toggle(t)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${tags.includes(t) ? "bg-primary text-primary-foreground border-primary" : "bg-secondary border-border"}`}>{t}</button>
          ))}
        </div>
      </div>
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Rating: {rating}</div>
        <Slider value={[rating]} onValueChange={(v) => setRating(v[0])} min={0} max={100} step={5} />
      </div>
      <Button onClick={send} disabled={busy} className="w-full">{busy ? "Sending..." : "Submit feedback"}</Button>
    </div>
  );
}
