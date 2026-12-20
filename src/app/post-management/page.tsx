import type { Metadata } from "next";
import { PostManagement } from "@/components/post-management";

export const metadata: Metadata = { title: "Post Management" };

export default function PostManagementPage() {
  return <PostManagement />;
}
