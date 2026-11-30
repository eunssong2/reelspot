CREATE TABLE atp.kakao_place_search_quota (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  day_start date NOT NULL DEFAULT CURRENT_DATE,
  day_requests integer NOT NULL DEFAULT 0 CHECK (day_requests >= 0),
  month_start date NOT NULL DEFAULT date_trunc('month', CURRENT_DATE)::date,
  month_requests integer NOT NULL DEFAULT 0 CHECK (month_requests >= 0),
  provider_blocked_at timestamptz
);

INSERT INTO atp.kakao_place_search_quota DEFAULT VALUES;
