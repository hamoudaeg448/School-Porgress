import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { loadReports } from "@/lib/report";
import ReportCard from "@/components/ReportCard";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function StudentReportPage({ params }) {
  const { id } = await params;
  const sid = Number(id);
  if (!Number.isInteger(sid)) notFound();
  const student = await db.student.findUnique({ where: { id: sid } });
  if (!student) notFound();
  const data = await loadReports({ classGroupId: student.classGroupId, studentId: sid });
  if (!data || data.reports.length === 0) notFound();

  return (
    <>
      <div className="no-print report-bar">
        <Link href={`/dashboard/students/${sid}`}>← Back to the profile</Link>
        <PrintButton />
      </div>
      <ReportCard
        report={data.reports[0]} cls={data.cls} year={data.year} classOverall={data.classOverall} termNames={data.termNames}
        school={process.env.SCHOOL_NAME || ""} printed={new Date().toISOString().slice(0, 10)}
      />
    </>
  );
}
