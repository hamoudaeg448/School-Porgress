import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import NavBar from "@/components/NavBar";
import { logout } from "../actions";

export default async function DashboardLayout({ children }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <>
      <NavBar name={session.name} logout={logout} />
      <main className="page">{children}</main>
    </>
  );
}
