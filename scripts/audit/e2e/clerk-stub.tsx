"use client";
// TEST-ONLY stand-in for @clerk/nextjs: always signed in as the local test user.
import type { ReactNode } from "react";
export function ClerkProvider({ children }: { children: ReactNode; [key: string]: unknown }) { return <>{children}</>; }
// Like real Clerk, return stable references so effects depending on getToken don't re-run every render.
const AUTH = { isLoaded: true, isSignedIn: true, userId: "user_e2e", sessionId: "sess_e2e",
               getToken: async () => "user_e2e", signOut: async () => {} };
export function useAuth() { return AUTH; }
export function useUser() { return { isLoaded: true, isSignedIn: true, user: { id: "user_e2e", fullName: "Test e2e" } }; }
function UserButtonBase(_: { children?: ReactNode; [key: string]: unknown }) { return <button type="button" aria-label="Test user">T</button>; }
UserButtonBase.MenuItems = function MenuItems(_: { children?: ReactNode }) { return null; };
UserButtonBase.Link = function Link(_: Record<string, unknown>) { return null; };
export const UserButton = UserButtonBase;
export function SignIn(_: Record<string, unknown>) { return <p>Sign-in widget (test stub)</p>; }
export function SignUp(_: Record<string, unknown>) { return <p>Sign-up widget (test stub)</p>; }
