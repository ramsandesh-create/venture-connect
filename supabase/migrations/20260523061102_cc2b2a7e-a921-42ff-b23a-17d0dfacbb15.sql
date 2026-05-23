
-- Enums
CREATE TYPE public.app_role AS ENUM ('founder', 'investor', 'admin');
CREATE TYPE public.access_level AS ENUM ('public', 'investor_only', 'nda_protected');
CREATE TYPE public.match_status AS ENUM ('pending', 'mutual_interest', 'rejected');

-- Profiles (base user data)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Roles (separate table for security)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- Security-definer role checker
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Founder profiles
CREATE TABLE public.founder_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  tagline TEXT,
  sector TEXT NOT NULL,
  stage TEXT NOT NULL,
  ask_amount NUMERIC NOT NULL DEFAULT 0,
  min_check_size NUMERIC NOT NULL DEFAULT 0,
  location TEXT,
  mrr NUMERIC,
  headcount INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Investor profiles
CREATE TABLE public.investor_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  firm_name TEXT NOT NULL,
  bio TEXT,
  ticket_size_min NUMERIC NOT NULL DEFAULT 0,
  ticket_size_max NUMERIC NOT NULL DEFAULT 0,
  stages_focus TEXT[] NOT NULL DEFAULT '{}',
  sectors_focus TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Pitch videos
CREATE TABLE public.pitch_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  founder_id UUID NOT NULL REFERENCES public.founder_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  duration_seconds INTEGER,
  access_level public.access_level NOT NULL DEFAULT 'public',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit log
CREATE TABLE public.video_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES public.pitch_videos(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Match signals (double opt-in)
CREATE TABLE public.match_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.match_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sender_id, receiver_id),
  CHECK (sender_id <> receiver_id)
);

-- Structured feedback
CREATE TABLE public.structured_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES public.pitch_videos(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tags TEXT[] NOT NULL DEFAULT '{}',
  rating INTEGER NOT NULL CHECK (rating >= 0 AND rating <= 100),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_founder_updated BEFORE UPDATE ON public.founder_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_investor_updated BEFORE UPDATE ON public.investor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_match_updated BEFORE UPDATE ON public.match_signals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founder_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pitch_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.structured_feedback ENABLE ROW LEVEL SECURITY;

-- Profiles: anyone authed can read; user updates own
CREATE POLICY "profiles_read_all" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- user_roles: user reads own role; insert own (set during onboarding)
CREATE POLICY "roles_read_own" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "roles_insert_own" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND role <> 'admin');

-- founder_profiles: any authed user reads; founder writes own
CREATE POLICY "founders_read_all" ON public.founder_profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "founders_insert_own" ON public.founder_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.has_role(auth.uid(), 'founder'));
CREATE POLICY "founders_update_own" ON public.founder_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- investor_profiles: any authed user reads; investor writes own
CREATE POLICY "investors_read_all" ON public.investor_profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "investors_insert_own" ON public.investor_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.has_role(auth.uid(), 'investor'));
CREATE POLICY "investors_update_own" ON public.investor_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- pitch_videos: founder manages own; viewers controlled in server fn (read allowed broadly, server fn gates streaming)
CREATE POLICY "videos_read_all" ON public.pitch_videos FOR SELECT TO authenticated USING (true);
CREATE POLICY "videos_insert_own" ON public.pitch_videos FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.founder_profiles fp WHERE fp.id = founder_id AND fp.user_id = auth.uid()));
CREATE POLICY "videos_update_own" ON public.pitch_videos FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.founder_profiles fp WHERE fp.id = founder_id AND fp.user_id = auth.uid()));
CREATE POLICY "videos_delete_own" ON public.pitch_videos FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.founder_profiles fp WHERE fp.id = founder_id AND fp.user_id = auth.uid()));

-- video_audit_logs: viewer can insert own; founder reads logs of own videos
CREATE POLICY "audit_insert_self" ON public.video_audit_logs FOR INSERT TO authenticated WITH CHECK (viewer_id = auth.uid());
CREATE POLICY "audit_read_own_videos" ON public.video_audit_logs FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.pitch_videos v
    JOIN public.founder_profiles fp ON fp.id = v.founder_id
    WHERE v.id = video_id AND fp.user_id = auth.uid()
  ));

-- match_signals: either party reads; sender inserts/updates
CREATE POLICY "signals_read_party" ON public.match_signals FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());
CREATE POLICY "signals_insert_sender" ON public.match_signals FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid());
CREATE POLICY "signals_update_party" ON public.match_signals FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

-- structured_feedback: investor inserts own; founder reads aggregated via server fn (RLS allows founder reads)
CREATE POLICY "feedback_insert_self" ON public.structured_feedback FOR INSERT TO authenticated
  WITH CHECK (reviewer_id = auth.uid() AND public.has_role(auth.uid(), 'investor'));
CREATE POLICY "feedback_read_reviewer" ON public.structured_feedback FOR SELECT TO authenticated
  USING (reviewer_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.pitch_videos v
    JOIN public.founder_profiles fp ON fp.id = v.founder_id
    WHERE v.id = video_id AND fp.user_id = auth.uid()
  ));

CREATE INDEX idx_videos_founder ON public.pitch_videos(founder_id);
CREATE INDEX idx_audit_video ON public.video_audit_logs(video_id);
CREATE INDEX idx_feedback_video ON public.structured_feedback(video_id);
CREATE INDEX idx_signals_receiver ON public.match_signals(receiver_id);
