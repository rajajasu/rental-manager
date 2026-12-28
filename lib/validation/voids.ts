// Void reasons: a fixed list plus optional details ("Other" needs details).
export function buildVoidReason(
  choice: string,
  details: string,
  allowed: readonly string[],
): { reason: string } | { error: string } {
  const d = details.trim();
  if (!allowed.includes(choice)) return { error: "Please choose a reason for voiding." };
  if (choice === "Other" && !d) return { error: "Please explain the reason when you choose Other." };
  return { reason: d ? `${choice} – ${d}` : choice };
}
