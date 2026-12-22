import type { CustomerLink, Member, Role } from "@doordelee/shared";

/** Where a signed-in user should land, from their chosen role and what they belong to. No Firebase import: used by the app shell. */
export function homePath(role: Role | null, memberships: Member[], links: CustomerLink[], lastBusinessId?: string | null): string {
  const owned = memberships.filter((m) => m.role === "owner");
  const staff = memberships.filter((m) => m.role === "staff");
  if (role === "owner") {
    const b = owned.find((m) => m.businessId === lastBusinessId) ?? owned[0];
    return b ? `/o/${b.businessId}/today` : "/o/setup";
  }
  if (role === "staff") {
    const b = staff.find((m) => m.businessId === lastBusinessId) ?? staff[0];
    return b ? `/s/${b.businessId}/today` : "/join";
  }
  if (role === "customer") return links.length ? "/c/home" : "/join";
  return "/welcome";
}
