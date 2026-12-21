import type { CustomerLink, Member, UserProfile } from "@doordelee/shared";
import type { User } from "firebase/auth";
import { createContext, use } from "react";

export type AuthState = {
  /** undefined while Firebase restores the session. */
  user: User | null | undefined;
  profile: UserProfile | null;
  memberships: Member[];
  links: CustomerLink[];
  /** True once profile, memberships and links have each loaded (from cache or server). */
  ready: boolean;
};

export const AuthContext = createContext<AuthState>({ user: undefined, profile: null, memberships: [], links: [], ready: false });
export const useAuth = () => use(AuthContext);
