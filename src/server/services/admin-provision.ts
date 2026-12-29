// Server-side provisioning of the dedicated Super Admin account.
//
// This is the ONLY code path that creates the Super Admin, and it runs only
// when an operator explicitly executes scripts/provision-admin.ts with the
// ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD environment
// variables set on the server (e.g. in Render). There is no HTTP route, no
// server action and no client-reachable trigger for it, and a normal user
// can never promote themselves through it:
//
// - If ADMIN_EMAIL already belongs to an ordinary account (registered
//   through the public form, no provisioned username), provisioning REFUSES
//   instead of silently escalating that account — the operator must pick
//   the designated admin email deliberately.
// - If the account was already provisioned (stored username matches), a
//   re-run is idempotent: it ensures the super_admin role and username, and
//   only resets the password back to the env initial value while
//   mustChangePassword is still pending (the recovery path for an initial
//   password that was never used). Once the password has been changed, a
//   re-run never overwrites it.
//
// The initial password exists in plaintext only in the server environment;
// at rest it is a bcrypt hash (cost 10, same as registration), and the
// account is flagged mustChangePassword so the first login is forced to
// replace it. Authentication afterwards is the ordinary Credentials flow:
// username or email + password, bcrypt-verified, roles read from
// user_roles. The username itself never confers the super_admin role.
import { hash } from "bcryptjs";
import { getRepositories } from "@/server/repositories";
import { SUPER_ADMIN_ROLE } from "@/server/authz/permissions";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_ROUNDS = 10;
const MAX_PASSWORD_BYTES = 72;
const utf8Encoder = new TextEncoder();

export class ProvisionError extends Error {}

export interface ProvisionResult {
  status: "created" | "existing";
  userId: number;
  username: string;
  email: string;
  mustChangePassword: boolean;
}

export type SuperAdminEnv = Record<string, string | undefined>;

function readProvisionEnv(env: SuperAdminEnv): { username: string; email: string; password: string } {
  const username = env.ADMIN_USERNAME?.trim().toLowerCase() ?? "";
  const email = env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const password = env.ADMIN_INITIAL_PASSWORD ?? "";

  if (!username || username.length < 3 || username.length > 64 || /[\s@]/.test(username)) {
    throw new ProvisionError(
      "ADMIN_USERNAME نامعتبر است: باید ۳ تا ۶۴ نویسه، بدون فاصله و بدون @ باشد.",
    );
  }
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
    throw new ProvisionError("ADMIN_EMAIL معتبر نیست.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ProvisionError(`ADMIN_INITIAL_PASSWORD باید حداقل ${MIN_PASSWORD_LENGTH} نویسه باشد.`);
  }
  if (utf8Encoder.encode(password).byteLength > MAX_PASSWORD_BYTES) {
    throw new ProvisionError("ADMIN_INITIAL_PASSWORD طولانی است؛ حداکثر ۷۲ بایت مجاز است.");
  }
  return { username, email, password };
}

export async function provisionSuperAdminFromEnv(
  env: SuperAdminEnv = process.env,
): Promise<ProvisionResult> {
  const { username, email, password } = readProvisionEnv(env);
  const repos = getRepositories();

  const byEmail = await repos.users.findByEmail(email);
  const byUsername = await repos.users.findByUsername(username);
  if (byEmail && byUsername && byEmail.id !== byUsername.id) {
    throw new ProvisionError(
      "ADMIN_EMAIL و ADMIN_USERNAME هر دو وجود دارند اما به دو حساب متفاوت اشاره می‌کنند؛ provisioning متوقف شد.",
    );
  }
  const existing = byEmail ?? byUsername;

  if (!existing) {
    const passwordHash = await hash(password, BCRYPT_ROUNDS);
    const user = await repos.users.createUser({
      name: "مدیر سیستم",
      email,
      username,
      passwordHash,
      mustChangePassword: true,
    });
    await repos.roles.grantRole(user.id, SUPER_ADMIN_ROLE);
    await repos.audit.log(user.id, "admin.provision", { mode: "created" });
    return {
      status: "created",
      userId: user.id,
      username,
      email,
      mustChangePassword: true,
    };
  }

  // An existing account may only be (re-)provisioned when it IS the account
  // this provisioning created earlier — recognized by the stored username.
  // Anything else (a normally registered user who happens to own the email)
  // is refused rather than escalated.
  if (existing.username !== username) {
    throw new ProvisionError(
      "ADMIN_EMAIL قبلاً به یک حساب عادی تعلق دارد و توسط provisioning ساخته نشده است؛ برای امنیت، ارتقای خودکار انجام نشد. از ایمیل اختصاصی مدیریت استفاده کن.",
    );
  }
  if (existing.email !== email) {
    throw new ProvisionError("ایمیل حساب provisioning‌شده با ADMIN_EMAIL نمی‌خواند؛ provisioning متوقف شد.");
  }

  await repos.roles.grantRole(existing.id, SUPER_ADMIN_ROLE);

  let mustChangePassword = existing.mustChangePassword ?? false;
  if (mustChangePassword) {
    // First login never happened (or never completed): resetting to the env
    // initial password is the operator's recovery path. The flag stays set,
    // so the next login is still forced to change it.
    const passwordHash = await hash(password, BCRYPT_ROUNDS);
    await repos.users.updatePasswordHash(existing.id, passwordHash, { mustChangePassword: true });
  }
  await repos.audit.log(existing.id, "admin.provision", { mode: "existing" });

  return {
    status: "existing",
    userId: existing.id,
    username,
    email,
    mustChangePassword,
  };
}
