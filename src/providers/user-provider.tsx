"use client";

import { createContext, use } from "react";

export interface ContextUser {
  id?: string;
  name?: string | null;
  email?: string | null;
  avatarFace?: number | string | null;
  role?: string | null;
}

const UserContext = createContext<{ user: ContextUser | null }>({
  user: null,
});

export function UserProvider({
  user,
  children,
}: {
  user: ContextUser | null;
  children: React.ReactNode;
}) {
  return <UserContext value={{ user }}>{children}</UserContext>;
}

export function useUser() {
  return use(UserContext);
}
