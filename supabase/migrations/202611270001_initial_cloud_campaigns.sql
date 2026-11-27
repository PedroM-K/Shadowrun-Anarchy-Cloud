-- Schema inicial para contas, sincronização de fichas, campanhas e rolagens em tempo real (Supabase)
-- Aplicado via Supabase MCP (migration: initial_cloud_campaigns_schema)

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA app_private TO authenticated;

CREATE OR REPLACE FUNCTION app_private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION app_private.crypto_roll_d6()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_byte int;
BEGIN
  LOOP
    v_byte := pg_catalog.get_byte(extensions.gen_random_bytes(1), 0);
    IF v_byte < 252 THEN
      RETURN (v_byte % 6) + 1;
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION app_private.crypto_roll_d6() FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(display_name)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE IF NOT EXISTS public.characters (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  local_legacy_id text,
  name text NOT NULL DEFAULT '',
  alias text NOT NULL DEFAULT '',
  metatype text NOT NULL DEFAULT 'Human',
  archetype text NOT NULL DEFAULT '',
  sheet_data jsonb NOT NULL,
  schema_version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_characters_owner_legacy
  ON public.characters (owner_id, local_legacy_id)
  WHERE local_legacy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_characters_owner_updated
  ON public.characters (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  gm_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  name text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(name)) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '',
  invite_code text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_campaigns_gm_id ON public.campaigns (gm_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_invite_upper ON public.campaigns (pg_catalog.upper(invite_code));

CREATE TABLE IF NOT EXISTS public.campaign_members (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('gm', 'player')),
  joined_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT uq_campaign_members_user UNIQUE (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_members_user ON public.campaign_members (user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_members_char ON public.campaign_members (character_id) WHERE character_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_campaign_members_camp_role ON public.campaign_members (campaign_id, role);

CREATE TABLE IF NOT EXISTS public.dice_rolls (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  roller_name text NOT NULL DEFAULT '',
  character_alias text NOT NULL DEFAULT '',
  roll_title text NOT NULL DEFAULT 'Rolagem D6',
  pool_size int NOT NULL CHECK (pool_size BETWEEN 1 AND 100),
  original_pool int NOT NULL CHECK (original_pool BETWEEN 1 AND 100),
  spec_name text NOT NULL DEFAULT '',
  spec_used boolean NOT NULL DEFAULT false,
  use_anarchy_die boolean NOT NULL DEFAULT true,
  use_edge_pre_roll boolean NOT NULL DEFAULT false,
  is_edge_reroll boolean NOT NULL DEFAULT false,
  parent_roll_id uuid REFERENCES public.dice_rolls(id) ON DELETE SET NULL,
  is_gm_secret boolean NOT NULL DEFAULT false,
  dice_json jsonb NOT NULL,
  hits int NOT NULL CHECK (hits >= 0),
  ones_count int NOT NULL CHECK (ones_count >= 0),
  glitch_status text NOT NULL CHECK (glitch_status IN ('none', 'glitch', 'exploit')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_dice_rolls_campaign_created
  ON public.dice_rolls (campaign_id, created_at DESC)
  WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dice_rolls_user_created
  ON public.dice_rolls (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dice_rolls_character_id
  ON public.dice_rolls (character_id);
CREATE INDEX IF NOT EXISTS idx_dice_rolls_parent_roll_id
  ON public.dice_rolls (parent_roll_id);
