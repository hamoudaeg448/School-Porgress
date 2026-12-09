import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import ProfileForm from "./ProfileForm";
import PasswordForm from "./PasswordForm";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  const user = await db.user.findUnique({ where: { id: Number(session?.uid) }, select: { name: true, email: true } });

  return (
    <>
      <h1>Profile settings</h1>
      <p className="muted">Your account details and password.</p>
      <div className="grid-2">
        <section className="card">
          <h2>Your details</h2>
          <p className="muted small">The email address is what you sign in with.</p>
          <ProfileForm user={user || { name: "", email: "" }} />
        </section>
        <section className="card">
          <h2>Change password</h2>
          <p className="muted small">Use at least 10 characters. A few random words work well and are easy to remember.</p>
          <PasswordForm />
        </section>
      </div>
      <section className="card narrow">
        <h2>Reset data</h2>
        <p className="muted small">Clear imported students and marks to start again. Asks for confirmation first.</p>
        <Link href="/dashboard/reset">Open reset data</Link>
      </section>
    </>
  );
}
