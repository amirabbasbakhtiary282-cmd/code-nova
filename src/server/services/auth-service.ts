// Canonical registration logic — used by both the REST route
// (/api/register, consumed by the form and by E2E tests) and any future
// server action. Validation + hashing + audit live here, once.
import { hash } from "bcryptjs";
import { getRepositories, isUniqueViolationError } from "@/server/repositories";
import type { PublicUser } from "@/server/repositories";
import { isRegistrationOpen } from "@/server/services/settings";

export type RegistrationErrorCode = "invalid" | "exists" | "closed";

export class RegistrationError extends Error {
  code: RegistrationErrorCode;
  constructor(code: RegistrationErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_ROUNDS = 10;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254; // RFC 5321 path limit
// bcrypt silently truncates its input at 72 bytes. Accepting longer passwords
// would mean distinct passwords sharing one effective secret, so reject them
// instead of hashing a truncated surprise.
const MAX_PASSWORD_BYTES = 72;
const utf8Encoder = new TextEncoder();

export function validateRegistrationInput(input: unknown): { name: string; email: string; password: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > MAX_NAME_LENGTH) {
    throw new RegistrationError("invalid", `نام باید بین ۲ تا ${MAX_NAME_LENGTH} نویسه باشد.`);
  }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
    throw new RegistrationError("invalid", "ایمیل معتبر نیست.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new RegistrationError("invalid", `رمز عبور باید حداقل ${MIN_PASSWORD_LENGTH} نویسه باشد.`);
  }
  if (utf8Encoder.encode(password).byteLength > MAX_PASSWORD_BYTES) {
    throw new RegistrationError("invalid", "رمز عبور طولانی است؛ حداکثر ۷۲ بایت مجاز است.");
  }
  return { name, email, password };
}

export async function registerUser(input: unknown): Promise<PublicUser> {
  // Server-enforced switch (super_admin setting, admin:settings:manage).
  // Defaults to open; a storage failure also fails open so legitimate users
  // are never locked out by an unrelated outage (the banner/audit path shows
  // the truth).
  if (!(await isRegistrationOpen())) {
    throw new RegistrationError("closed", "ثبت‌نام موقتاً بسته شده است؛ بعداً دوباره تلاش کنید.");
  }
  const { name, email, password } = validateRegistrationInput(input);
  const repos = getRepositories();

  const existing = await repos.users.findByEmail(email);
  if (existing) {
    throw new RegistrationError("exists", "این ایمیل قبلاً ثبت شده است.");
  }

  const passwordHash = await hash(password, BCRYPT_ROUNDS);

  let user;
  try {
    user = await repos.users.createUser({ name, email, passwordHash });
  } catch (error) {
    // Two simultaneous registrations can both pass the pre-check above. The
    // unique index on users.email is the real arbiter, so a lost race must map
    // to the same "email already exists" answer instead of a 500.
    if (isUniqueViolationError(error)) {
      throw new RegistrationError("exists", "این ایمیل قبلاً ثبت شده است.");
    }
    throw error;
  }

  await repos.audit.log(user.id, "user.register", { email });

  return { id: user.id, name: user.name, email: user.email };
}
