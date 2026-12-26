import type { Metadata } from "next";
import AdminGate from "@/components/AdminGate";

export const metadata: Metadata = { title: "管理后台", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
