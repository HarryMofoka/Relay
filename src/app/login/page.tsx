import type { Metadata } from "next";
import { LoginFlow } from "@/components/LoginFlow";

export const metadata: Metadata = {
  title: "Sign In — RELAY",
  description: "Sign in to your RELAY workspace to manage active workflows and team approvals.",
};

export default function LoginPage() {
  return <LoginFlow />;
}
