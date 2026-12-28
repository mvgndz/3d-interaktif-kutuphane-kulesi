import type { Metadata } from "next";
import { BookForm } from "@/components/admin/book-form";
import { AdminHeader } from "@/components/admin/ui";
import { getBookFormOptions } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Kitap ekle" };

export default async function NewBookPage() {
  await requirePermission("catalog:manage");
  return <div className="max-w-5xl"><AdminHeader title="Kitap ekle" /><BookForm options={await getBookFormOptions()} /></div>;
}
