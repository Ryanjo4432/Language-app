-- Optional e-mail + password login (users.email already exists and is unique). Only a salted scrypt hash is stored.
alter table users add column password_hash text;
