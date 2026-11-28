import { Suspense } from "react";
import type { Metadata } from "next";
import { SignupFlow } from "@/components/SignupFlow";

export const metadata: Metadata = {
  title: "Sign Up — RELAY",
  description:
    "Create your RELAY workspace and configure your first resilient workflow in under a minute.",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <SignupFlow />
    </Suspense>
  );
}
