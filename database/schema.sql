-- Jay's KusinaConnect: tables used by Registration, Login and the System Admin pages.
-- Names and types follow the SDD data dictionary. Other modules' tables are not included yet.
CREATE TABLE IF NOT EXISTS roles (
  role_id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL UNIQUE,
  manage_users BOOLEAN NOT NULL, view_users BOOLEAN NOT NULL,
  manage_appointments BOOLEAN NOT NULL, view_appointments BOOLEAN NOT NULL,
  manage_content BOOLEAN NOT NULL, manage_contact_messages BOOLEAN NOT NULL,
  manage_schedules BOOLEAN NOT NULL, view_schedules BOOLEAN NOT NULL,
  view_logs BOOLEAN NOT NULL
);
-- Reference data (not sample data): the four roles. Confirm the flags with your team.
INSERT IGNORE INTO roles (role_name, manage_users, view_users, manage_appointments, view_appointments, manage_content, manage_contact_messages, manage_schedules, view_schedules, view_logs) VALUES
 ('System Admin', 1,1,0,0,0,1,0,0,1),
 ('Owner',        0,0,0,0,1,1,0,0,0),
 ('Event Organizer', 0,0,1,1,0,1,1,1,0),
 ('Customer',     0,0,0,0,0,0,0,0,0);

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  role_id INT NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  contact_number VARCHAR(11) NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT 0,
  failed_attempts TINYINT NOT NULL DEFAULT 0,
  lockout_until DATETIME NULL,
  last_login_at DATETIME NULL,
  terms_accepted_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  FOREIGN KEY (role_id) REFERENCES roles(role_id)
);
CREATE TABLE IF NOT EXISTS otp_tokens (
  otp_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  purpose ENUM('Registration','Password Reset','Email Change','Account Creation') NOT NULL,
  attempts TINYINT NOT NULL DEFAULT 0,
  code_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS trusted_devices (
  device_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  last_activity_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  activity VARCHAR(50) NOT NULL,
  target_type VARCHAR(50) NULL,
  target_id INT NULL,
  logged_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS system_error_logs (
  error_id INT AUTO_INCREMENT PRIMARY KEY,
  error_type VARCHAR(50) NOT NULL,
  error_message TEXT NOT NULL,
  logged_at DATETIME NOT NULL
);
CREATE TABLE IF NOT EXISTS contact_messages (
  message_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NULL,
  sender_name VARCHAR(255) NOT NULL,
  sender_email VARCHAR(255) NOT NULL,
  category ENUM('Kitchenette','Tech','Event') NOT NULL,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('Awaiting Reply','Replied') NOT NULL,
  sent_at DATETIME NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS contact_replies (
  reply_id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL UNIQUE,
  replied_by INT NOT NULL,
  reply_message TEXT NOT NULL,
  replied_at DATETIME NOT NULL,
  FOREIGN KEY (message_id) REFERENCES contact_messages(message_id),
  FOREIGN KEY (replied_by) REFERENCES users(user_id)
);
