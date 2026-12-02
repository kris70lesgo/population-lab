import type { Metadata } from "next";
import SimulatorDashboard from "@/components/SimulatorDashboard";

export const metadata: Metadata = {
  title: "Dashboard — Population Lab",
  description: "Compare synthetic audience responses across price scenarios and panel sizes.",
};

export default function DashboardPage() {
  return <SimulatorDashboard />;
}
