-- Corrige uso de expressões SQL reservadas (COALESCE, NULLIF, GREATEST, LEAST) com prefixo inválido pg_catalog.

CREATE OR REPLACE FUNCTION app_private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_name text;
BEGIN
  v_name := pg_catalog.btrim(
    COALESCE(
      NEW.raw_user_meta_data->>'display_name',
      pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1),
      'Runner'
    )
  );
  IF v_name = '' THEN
    v_name := 'Runner';
  END IF;
  v_name := pg_catalog.left(v_name, 60);

  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, v_name)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$function$;
