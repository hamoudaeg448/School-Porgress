import Link from "next/link";
import { loadReports } from "@/lib/report";
import ReportCard from "@/components/ReportCard";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function ClassReportsPage({ searchParams }) {
  const sp = await searchParams;
  const classId = Number(sp?.class) || null;
  const data = classId ? await loadReports({ classGroupId: classId }) : null;

  if (!data) {
    return (
      <section className="empty">
        <h2>Choose a class</h2>
        <p><Link href="/dashboard/students">Go to Students</Link> and pick a class to print.</p>
      </section>
    );
  }
  const printed = new Date().toISOString().slice(0, 10);
  return (
    <>
      <div className="no-print report-bar">
        <Link href="/dashboard/students">← Students</Link>
        <span className="muted">{data.reports.length} reports for class {data.cls.name}. Each prints on its own page.</span>
        <PrintButton label="Print all or save as PDF" />
      </div>
      {data.reports.map((r) => (
        <ReportCard
          key={r.student.id} report={r} cls={data.cls} year={data.year} classOverall={data.classOverall} termNames={data.termNames}
          school={process.env.SCHOOL_NAME || ""} printed={printed}
        />
      ))}
    </>
  );
}
