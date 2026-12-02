import type { Metadata } from "next";
import LandingPage from "@/components/LandingPage";

export const metadata: Metadata = {
  title: "Population Lab — Test a decision before it ships",
  description:
    "Explore product and pricing questions with a transparent synthetic market simulation.",
};

export default function Home() {
  return <LandingPage />;
}
