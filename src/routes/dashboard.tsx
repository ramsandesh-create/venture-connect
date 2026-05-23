import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getVideoMetrics } from "@/lib/platform.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Founder Dashboard — Equity Pulse" }, { name: "description", content: "Manage your pitch videos and view feedback." }] }),
  component: Dashboard,
});

function Dashboard() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
    if (!loading && user && role && role !== "founder") navigate({ to: "/discover" });
  }, [loading, user, role, navigate]);

  const { data: profile } = useQuery({
    queryKey: ["founder-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("founder_profiles").select("*").eq("user_id", user!.id).maybeSingle();
      return data;
    },
  });

  const { data: videos } = useQuery({
    queryKey: ["my-videos", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from("pitch_videos").select("*").eq("founder_id", profile!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [accessLevel, setAccessLevel] = useState<"public" | "investor_only" | "nda_protected">("investor_only");

  const addVideo = async () => {
    if (!profile || !title || !videoUrl) return;
    const { error } = await supabase.from("pitch_videos").insert({
      founder_id: profile.id, title, video_url: videoUrl, access_level: accessLevel,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Video added");
      setTitle(""); setVideoUrl("");
      qc.invalidateQueries({ queryKey: ["my-videos"] });
    }
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-serif text-4xl text-primary">Founder Dashboard</h1>
        {profile && <p className="mt-2 text-muted-foreground">{profile.company_name} · {profile.stage} · {profile.sector}</p>}

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 space-y-6">
            <div className="glass-card rounded-2xl p-6">
              <h2 className="font-serif text-2xl text-primary mb-4">Add pitch video</h2>
              <div className="space-y-3">
                <div><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} className="mt-1" placeholder="Series A pitch — Aug 2026" /></div>
                <div><Label>Video URL (MP4 or HLS)</Label><Input value={videoUrl} onChange={e => setVideoUrl(e.target.value)} className="mt-1" placeholder="https://..." /></div>
                <div>
                  <Label>Access level</Label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["public", "investor_only", "nda_protected"] as const).map(a => (
                      <button key={a} onClick={() => setAccessLevel(a)}
                        className={`px-3 py-2 rounded-md text-xs font-medium border transition-colors ${accessLevel === a ? "bg-primary text-primary-foreground border-primary" : "bg-secondary border-border"}`}>
                        {a.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
                <Button onClick={addVideo} className="w-full">Add video</Button>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-serif text-2xl text-primary">Your videos</h2>
              {(videos ?? []).length === 0 && <div className="glass-card rounded-xl p-8 text-center text-muted-foreground">No videos yet.</div>}
              {(videos ?? []).map((v) => <VideoRow key={v.id} video={v} />)}
            </div>
          </section>

          <aside className="space-y-6">
            <div className="glass-card rounded-2xl p-6">
              <h3 className="font-serif text-lg text-primary">Anti-ghosting metrics</h3>
              <p className="mt-2 text-xs text-muted-foreground">Aggregated feedback unlocks per video once 5 unique investors have watched.</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function VideoRow({ video }: { video: any }) {
  const getMetrics = useServerFn(getVideoMetrics);
  const { data: metrics } = useQuery({
    queryKey: ["metrics", video.id],
    queryFn: () => getMetrics({ data: { videoId: video.id } }),
  });

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex justify-between items-start gap-4">
        <div className="min-w-0">
          <h4 className="font-medium text-primary truncate">{video.title}</h4>
          <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest">{video.access_level.replace("_", " ")}</p>
        </div>
        {metrics && (
          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Unique viewers</div>
            <div className="font-serif text-2xl text-brand">{metrics.uniqueViewers}</div>
          </div>
        )}
      </div>
      {metrics?.masked && (
        <div className="mt-4 rounded-lg bg-brand/5 p-3 border border-brand/20">
          <p className="text-xs text-muted-foreground">
            Sentiment metrics unlock after <span className="text-brand font-semibold">{metrics.unlockAt - metrics.uniqueViewers} more</span> unique viewer{metrics.unlockAt - metrics.uniqueViewers === 1 ? "" : "s"}.
          </p>
        </div>
      )}
      {metrics && !metrics.masked && (
        <div className="mt-4 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Avg rating</span>
            <span className="font-semibold text-primary">{metrics.avgRating}/100</span>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Top reasons</div>
            <div className="flex flex-wrap gap-2">
              {metrics.topReasons.map(r => (
                <span key={r.tag} className="text-xs px-2 py-1 rounded-full bg-secondary text-secondary-foreground">{r.tag} · {r.count}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
