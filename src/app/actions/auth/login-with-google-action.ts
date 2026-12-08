"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/utils/supabase/server";

export const signInWithGoogleAction = async (formData: FormData) => {
  const supabase = await createClient();

  const h = await headers();
  const forwardedHost = h.get("x-forwarded-host");
  const forwardedProto = h.get("x-forwarded-proto") ?? "https";
  const origin = forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : h.get("origin");

  const requestedRedirect = formData.get("redirect_to")?.toString();
  const redirectTo = requestedRedirect?.startsWith("/") && !requestedRedirect.startsWith("//")
    ? requestedRedirect
    : "/";

  // Explicitly set the redirect URL to the auth callback endpoint
  const redirectUrl = `${origin}/auth/callback?redirect_to=${encodeURIComponent(redirectTo)}`;

  const { error, data } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectUrl,
      // Add any needed query parameters
      queryParams: {
        // Add domain check parameter
        hd: "*", // This will ensure we get the email domain
        prompt: "select_account",
      },
    },
  });

  if (error) {
    console.error("Error initiating Google sign-in:", error.message);
    throw new Error("Failed to sign in with Google: " + error.message);
  }

  return redirect(data.url);
};