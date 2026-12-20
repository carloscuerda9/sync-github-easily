CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _role public.app_role;
  _status public.account_status;
  _full_name TEXT;
  _phone TEXT;
  _profile_data JSONB;
  _club_id UUID;
  _club_code TEXT;
BEGIN
  -- Sign-up never grants superadmin: emails are not verified, so an email match is not proof of identity.
  _role := CASE NEW.raw_user_meta_data->>'role'
    WHEN 'physio' THEN 'physio'::public.app_role
    WHEN 'coach' THEN 'coach'::public.app_role
    ELSE 'player'::public.app_role
  END;
  IF _role IN ('player', 'coach') THEN
    _status := 'approved';
  ELSE
    _status := 'pending';
  END IF;

  _full_name := NEW.raw_user_meta_data->>'full_name';
  _phone := NEW.raw_user_meta_data->>'phone';
  _profile_data := COALESCE(NEW.raw_user_meta_data->'profile_data', '{}'::jsonb);
  _club_code := upper(NULLIF(NEW.raw_user_meta_data->>'club_code', ''));

  -- Every role, physios included, joins an existing club with its code.
  -- Sign-up never creates a club, so nobody ends up in a second club by mistake.
  IF _club_code IS NULL THEN
    RAISE EXCEPTION 'Debes introducir un código de club';
  END IF;
  SELECT id INTO _club_id FROM public.clubs WHERE code = _club_code;
  IF _club_id IS NULL THEN
    RAISE EXCEPTION 'Código de club no válido: %', _club_code;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role, status, profile_data, club_id)
  VALUES (NEW.id, NEW.email, _full_name, _phone, _role, _status, _profile_data, _club_id);

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);

  RETURN NEW;
END;
$function$;