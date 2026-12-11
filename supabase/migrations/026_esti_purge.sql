-- 026_esti_purge.sql: личните данни на гостите се трият 30 дни след напускане
-- Идемпотентна. Престоят пази само кога са изтрити, за да не излиза като „ЕСТИ липсва“.

ALTER TABLE reservations ADD COLUMN IF NOT EXISTS esti_purged_at timestamptz;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS esti_purged_at timestamptz;

-- Трие гостите на престоите с напускане на или преди p_cutoff. Връща броя изтрити хора.
CREATE OR REPLACE FUNCTION purge_esti_guests(p_cutoff date) RETURNS integer
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
  WITH gone_r AS (
    DELETE FROM esti_guests g USING reservations r
    WHERE g.reservation_id = r.id AND COALESCE(r.check_out_date, r.check_in_date) <= p_cutoff
    RETURNING g.reservation_id
  ), gone_b AS (
    DELETE FROM esti_guests g USING external_blocks b
    WHERE g.external_block_id = b.id AND b.end_date <= p_cutoff
    RETURNING g.external_block_id
  ), mark_r AS (
    UPDATE reservations SET esti_purged_at = now() WHERE id IN (SELECT reservation_id FROM gone_r) RETURNING 1
  ), mark_b AS (
    UPDATE external_blocks SET esti_purged_at = now() WHERE id IN (SELECT external_block_id FROM gone_b) RETURNING 1
  )
  -- Всички изрази в WITH се изпълняват докрай, дори да не се четат.
  SELECT (SELECT count(*) FROM gone_r) + (SELECT count(*) FROM gone_b) INTO n;
  RETURN n;
END;
$$;

-- Само за нощната задача (service_role).
REVOKE ALL ON FUNCTION purge_esti_guests(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION purge_esti_guests(date) TO service_role;
