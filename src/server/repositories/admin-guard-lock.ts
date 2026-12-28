// Shared transaction-scoped advisory lock for every privileged admin write.
//
// User-role changes, account enable/disable and course publish/reorder writes
// all serialize on the SAME key: the rules that protect the admin surface
// ("at least one enabled admin", "one position per move") are only meaningful
// if completely unrelated admin mutations cannot interleave around them.
// Keeping one shared key also makes the invariant easy to reason about.
export const ADMIN_GUARD_LOCK = 724_101;
