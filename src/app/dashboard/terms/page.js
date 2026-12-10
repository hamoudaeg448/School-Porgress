import { db } from "@/lib/db";
import { getCurrentYear } from "@/lib/year";
import { TermForm, YearForm } from "./TermForms";

export const dynamic = "force-dynamic";

const iso = (d) => d.toISOString().slice(0, 10);

export default async function TermsPage() {
  const year = await getCurrentYear();
  if (!year) return <section className="empty"><h2>No academic year found</h2></section>;
  const terms = await db.term.findMany({ where: { yearId: year.id }, orderBy: { number: "asc" } });

  return (
    <>
      <h1>Terms</h1>
      <p className="muted">
        Rename the terms of the academic year, for example “First term” or “Autumn”. The names appear on the overview, subject pages, profiles, imports and reports.
      </p>
      <section className="card">
        <h2>Academic year</h2>
        <YearForm year={{ id: year.id, name: year.name }} />
      </section>
      <section className="card">
        <h2>Terms</h2>
        {terms.map((t) => (
          <TermForm key={t.id} term={{ id: t.id, number: t.number, name: t.name, startsOn: iso(t.startsOn), endsOn: iso(t.endsOn) }} />
        ))}
      </section>
    </>
  );
}
