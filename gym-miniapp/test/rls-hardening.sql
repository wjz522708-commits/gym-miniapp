DO $do$
DECLARE
  t text;
  cmd text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bookings','checkins','memberships','entries','body_tests','orders']
  LOOP
    FOREACH cmd IN ARRAY ARRAY['select','insert','update','delete']
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_' || cmd || '_own', t);
      IF cmd = 'select' THEN
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated, anon USING (owner_id = auth.uid() AND auth.uid() <> %L)', t || '_select_own', t, 'anon');
      ELSIF cmd = 'insert' THEN
        EXECUTE format('CREATE POLICY %I ON %I FOR INSERT TO authenticated, anon WITH CHECK (owner_id = auth.uid() AND auth.uid() <> %L)', t || '_insert_own', t, 'anon');
      ELSIF cmd = 'update' THEN
        EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE TO authenticated, anon USING (owner_id = auth.uid() AND auth.uid() <> %L) WITH CHECK (owner_id = auth.uid() AND auth.uid() <> %L)', t || '_update_own', t, 'anon', 'anon');
      ELSE
        EXECUTE format('CREATE POLICY %I ON %I FOR DELETE TO authenticated, anon USING (owner_id = auth.uid() AND auth.uid() <> %L)', t || '_delete_own', t, 'anon');
      END IF;
    END LOOP;
  END LOOP;
END
$do$;
