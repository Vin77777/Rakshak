CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

ALTER TABLE IF EXISTS incidents ADD COLUMN IF NOT EXISTS geom GEOMETRY(Point, 4326);

CREATE OR REPLACE FUNCTION update_geom()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
        NEW.geom = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_update_geom') THEN
        CREATE TRIGGER trg_update_geom
        BEFORE INSERT OR UPDATE ON incidents
        FOR EACH ROW
        EXECUTE FUNCTION update_geom();
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_incidents_geom ON incidents USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_currency_reports_geom ON currency_reports
    USING GIST (
        CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
        ELSE NULL END
    );
