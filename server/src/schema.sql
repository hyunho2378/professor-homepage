CREATE TABLE IF NOT EXISTS profile (
  id INT PRIMARY KEY DEFAULT 1,
  name_ko TEXT NOT NULL DEFAULT '',
  name_en TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  affiliation TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  research TEXT NOT NULL DEFAULT '',
  career TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  links JSONB NOT NULL DEFAULT '[]',
  photo_file_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  storage TEXT NOT NULL,
  drive_id TEXT,
  local_path TEXT,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size BIGINT NOT NULL DEFAULT 0,
  view_url TEXT,
  uploaded_by INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS offerings (
  id SERIAL PRIMARY KEY,
  subject_id INT NOT NULL REFERENCES subjects(id),
  semester TEXT NOT NULL,
  title_raw TEXT NOT NULL DEFAULT '',
  section_code TEXT NOT NULL DEFAULT '',
  lti_context_id TEXT UNIQUE,
  visibility TEXT NOT NULL DEFAULT 'members',
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS weeks (
  id SERIAL PRIMARY KEY,
  offering_id INT NOT NULL REFERENCES offerings(id),
  position INT NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS materials (
  id SERIAL PRIMARY KEY,
  offering_id INT NOT NULL REFERENCES offerings(id),
  week_id INT REFERENCES weeks(id),
  kind TEXT NOT NULL DEFAULT 'file',
  title TEXT NOT NULL DEFAULT '',
  url TEXT,
  file_id TEXT REFERENCES files(id),
  visibility TEXT NOT NULL DEFAULT 'members',
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  lti_key TEXT NOT NULL,
  lti_user_id TEXT NOT NULL,
  student_no TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (lti_key, lti_user_id)
);
CREATE TABLE IF NOT EXISTS enrollments (
  user_id INT NOT NULL REFERENCES users(id),
  offering_id INT NOT NULL REFERENCES offerings(id),
  role TEXT NOT NULL DEFAULT 'learner',
  PRIMARY KEY (user_id, offering_id)
);
CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  offering_id INT NOT NULL REFERENCES offerings(id),
  user_id INT REFERENCES users(id),
  title TEXT NOT NULL DEFAULT '',
  members TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  link_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS submission_files (
  submission_id INT NOT NULL REFERENCES submissions(id),
  file_id TEXT NOT NULL REFERENCES files(id),
  position INT NOT NULL DEFAULT 0,
  PRIMARY KEY (submission_id, file_id)
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INT,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS lti_nonces (
  nonce TEXT PRIMARY KEY,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS error_log (
  id SERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  where_ TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT ''
);
INSERT INTO profile (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE offerings ADD COLUMN IF NOT EXISTS starts_on DATE;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS headline TEXT NOT NULL DEFAULT '';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS education TEXT NOT NULL DEFAULT '';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS books TEXT NOT NULL DEFAULT '';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS activities TEXT NOT NULL DEFAULT '';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS teaching TEXT NOT NULL DEFAULT '';
ALTER TABLE offerings ADD COLUMN IF NOT EXISTS school TEXT NOT NULL DEFAULT '한림대학교';
CREATE TABLE IF NOT EXISTS upload_attempts (
  id SERIAL PRIMARY KEY,
  user_id INT,
  offering_id INT,
  name TEXT NOT NULL DEFAULT '',
  size BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  offering_id INT NOT NULL REFERENCES offerings(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_at TIMESTAMPTZ,
  accept_late BOOLEAN NOT NULL DEFAULT TRUE,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS assignment_id INT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS portfolio_ok BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS cover_file_id TEXT;
ALTER TABLE offerings ADD COLUMN IF NOT EXISTS last_launch_at TIMESTAMPTZ;
ALTER TABLE offerings ADD COLUMN IF NOT EXISTS copied_from INT;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS team_name TEXT NOT NULL DEFAULT '';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS position INT NOT NULL DEFAULT 0;
