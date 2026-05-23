import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// ====== MATCH SIGNAL: double opt-in ======
export const sendInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ receiverId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.receiverId === userId) {
      return { status: "error" as const, message: "Cannot signal yourself" };
    }

    // Check counter-signal
    const { data: counter } = await supabase
      .from("match_signals")
      .select("id, status")
      .eq("sender_id", data.receiverId)
      .eq("receiver_id", userId)
      .maybeSingle();

    if (counter) {
      await supabase
        .from("match_signals")
        .update({ status: "mutual_interest" })
        .eq("id", counter.id);

      // Upsert this side too
      await supabase.from("match_signals").upsert(
        { sender_id: userId, receiver_id: data.receiverId, status: "mutual_interest" },
        { onConflict: "sender_id,receiver_id" },
      );

      return { status: "mutual_interest" as const, message: "It's a match!" };
    }

    const { error } = await supabase
      .from("match_signals")
      .upsert(
        { sender_id: userId, receiver_id: data.receiverId, status: "pending" },
        { onConflict: "sender_id,receiver_id" },
      );

    if (error) return { status: "error" as const, message: error.message };
    return { status: "pending" as const, message: "Interest signaled" };
  });

// ====== VIDEO STREAM: tiered access + audit log ======
export const requestVideoStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ videoId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: video } = await supabase
      .from("pitch_videos")
      .select("id, video_url, access_level, founder_id, founder_profiles!inner(user_id)")
      .eq("id", data.videoId)
      .maybeSingle();

    if (!video) return { ok: false as const, reason: "Video not found" };

    // Get viewer role
    const { data: roleRow } = await supabase
      .from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    const role = roleRow?.role;

    const founderUserId = (video as any).founder_profiles?.user_id;
    const isOwnVideo = founderUserId === userId;

    if (!isOwnVideo) {
      if (video.access_level === "investor_only" && role !== "investor") {
        return { ok: false as const, reason: "Verified investors only" };
      }
      if (video.access_level === "nda_protected") {
        // Require mutual match between viewer and founder
        const { data: match } = await supabase
          .from("match_signals")
          .select("status")
          .or(`and(sender_id.eq.${userId},receiver_id.eq.${founderUserId}),and(sender_id.eq.${founderUserId},receiver_id.eq.${userId})`)
          .eq("status", "mutual_interest")
          .maybeSingle();
        if (!match) return { ok: false as const, reason: "NDA-protected — mutual match required" };
      }
    }

    const ip = (() => { try { return getRequestIP({ xForwardedFor: true }) ?? "unknown"; } catch { return "unknown"; } })();

    await supabase.from("video_audit_logs").insert({
      video_id: data.videoId,
      viewer_id: userId,
      ip_address: ip,
    });

    return {
      ok: true as const,
      manifestUrl: video.video_url,
      watermark: `USER-${userId.slice(0, 8)} • ${new Date().toISOString().slice(0, 16)}`,
    };
  });

// ====== FEEDBACK ======
export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      videoId: z.string().uuid(),
      tags: z.array(z.string().min(1).max(60)).min(1).max(10),
      rating: z.number().int().min(0).max(100),
      comment: z.string().max(1000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("structured_feedback").insert({
      video_id: data.videoId,
      reviewer_id: userId,
      tags: data.tags,
      rating: data.rating,
      comment: data.comment ?? null,
    });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

// ====== AGGREGATED METRICS (masked until 5 unique viewers) ======
export const getVideoMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ videoId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: viewers } = await supabase
      .from("video_audit_logs")
      .select("viewer_id")
      .eq("video_id", data.videoId);

    const uniqueViewers = new Set((viewers ?? []).map((v) => v.viewer_id)).size;
    const totalViews = viewers?.length ?? 0;

    if (uniqueViewers < 5) {
      return {
        masked: true as const,
        uniqueViewers,
        totalViews,
        unlockAt: 5,
      };
    }

    const { data: feedback } = await supabase
      .from("structured_feedback")
      .select("tags, rating")
      .eq("video_id", data.videoId);

    const tagCounts: Record<string, number> = {};
    let ratingSum = 0;
    (feedback ?? []).forEach((f) => {
      ratingSum += f.rating;
      (f.tags ?? []).forEach((t: string) => { tagCounts[t] = (tagCounts[t] || 0) + 1; });
    });

    const topReasons = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([tag, count]) => ({ tag, count }));

    return {
      masked: false as const,
      uniqueViewers,
      totalViews,
      reviewCount: feedback?.length ?? 0,
      avgRating: feedback?.length ? Math.round(ratingSum / feedback.length) : 0,
      topReasons,
    };
  });
