-- Corrige ambiguidade da coluna campaign_id na RPC join_campaign_by_code
-- Causa: RETURNS TABLE(campaign_id uuid, ...) declara variáveis OUT com o mesmo nome das colunas de public.campaign_members.

CREATE OR REPLACE FUNCTION public.join_campaign_by_code(
  p_invite_code text,
  p_character_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(
  campaign_id uuid,
  campaign_name text,
  role text,
  character_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := (select auth.uid());
  v_code text := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_invite_code, '')));
  v_camp public.campaigns;
  v_role text := 'player';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação necessária.';
  END IF;

  PERFORM public.ensure_my_profile(NULL);

  SELECT * INTO v_camp
  FROM public.campaigns c
  WHERE pg_catalog.upper(c.invite_code) = v_code
    AND c.is_active = true
  LIMIT 1;

  IF v_camp.id IS NULL THEN
    RAISE EXCEPTION 'Convite inválido ou campanha encerrada.';
  END IF;

  IF p_character_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.characters ch WHERE ch.id = p_character_id AND ch.owner_id = v_uid
    ) THEN
      RAISE EXCEPTION 'Você só pode vincular uma ficha da sua própria conta.';
    END IF;
  END IF;

  IF v_camp.gm_id = v_uid THEN
    v_role := 'gm';
  END IF;

  INSERT INTO public.campaign_members (campaign_id, user_id, character_id, role)
  VALUES (v_camp.id, v_uid, p_character_id, v_role)
  ON CONFLICT ON CONSTRAINT uq_campaign_members_user DO UPDATE
    SET character_id = EXCLUDED.character_id,
        updated_at = pg_catalog.now();

  RETURN QUERY
  SELECT v_camp.id, v_camp.name, v_role, p_character_id;
END;
$function$;
