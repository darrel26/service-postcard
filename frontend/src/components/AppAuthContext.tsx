"use client";

import { createContext, useContext } from "react";
import { useAuth, useUser } from "@clerk/nextjs";

export interface AppAuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  isAdmin: boolean;
  userId: string | null;
  getToken: () => Promise<string | null>;
}

const defaultAuthState: AppAuthState = {
  isLoaded: true,
  isSignedIn: false,
  isAdmin: false,
  userId: null,
  getToken: async () => null,
};

const AppAuthContext = createContext<AppAuthState>(defaultAuthState);

export function ClerkAuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user } = useUser();

  const role = (user?.publicMetadata as Record<string, unknown> | undefined)
    ?.role;
  const isAdmin = typeof role === "string" && role.toLowerCase() === "admin";

  return (
    <AppAuthContext.Provider
      value={{
        isLoaded: Boolean(isLoaded),
        isSignedIn: Boolean(isSignedIn),
        isAdmin,
        userId: userId ?? null,
        getToken: async () => {
          try {
            return await getToken();
          } catch {
            return null;
          }
        },
      }}
    >
      {children}
    </AppAuthContext.Provider>
  );
}

export function useAppAuth(): AppAuthState {
  return useContext(AppAuthContext);
}
