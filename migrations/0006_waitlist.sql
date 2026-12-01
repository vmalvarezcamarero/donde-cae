-- Lista de espera de Gravle Studio. Pégalo en la consola de D1 una sola vez (después de 0005_push.sql).
-- Solo guarda el email, para qué lo usaría la persona y de dónde viene. Sin IP ni nada más.
CREATE TABLE IF NOT EXISTS waitlist (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  use_case   TEXT,                 -- 'tiktok' | 'youtube' | 'fun' (opcional)
  source     TEXT,                 -- de dónde llegó (?ref=...), opcional
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS waitlist_created ON waitlist (created_at);
