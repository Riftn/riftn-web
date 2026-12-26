-- Update the four payment labels used in new fraction notifications.
-- Preserve trigger bindings, grants, existing messages and trade amounts.
DO $migration$
DECLARE
  target regprocedure;
  definition text;
  updated text;
  expected integer;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.notify_fraction_offer()'::regprocedure,
    'public.notify_fraction_trade()'::regprocedure,
    'public.notify_fraction_trade_settled()'::regprocedure
  ]
  LOOP
    definition := pg_get_functiondef(target);
    expected := CASE WHEN target = 'public.notify_fraction_trade()'::regprocedure THEN 2 ELSE 1 END;
    updated := replace(definition, ''' DHB/fraction for ''', ''' tokens/fraction for ''');
    updated := replace(updated, ''' DHB for ''', ''' tokens for ''');
    updated := replace(updated, ''' DHB to complete the trade''', ''' tokens to complete the trade''');
    updated := replace(updated, ''' DHB''', ''' tokens''');

    -- Stop the whole migration on unexpected wording or a changed trigger.
    IF length(updated) - length(definition) <> expected * 3
       OR position(' DHB' in updated) > 0 THEN
      RAISE EXCEPTION 'Unexpected fraction notification format in %', target;
    END IF;
    EXECUTE updated;
  END LOOP;
END;
$migration$;
