import { db } from "@/lib/db";
import UndoForm from "./UndoForm";

export const dynamic = "force-dynamic";

const when = (d) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

export default async function ImportsPage() {
  const batches = await db.importBatch.findMany({
    orderBy: { id: "desc" },
    take: 100,
    include: { user: { select: { name: true } }, _count: { select: { results: true, students: true } } },
  });

  return (
    <>
      <h1>Import history</h1>
      <p className="muted">Every import is recorded here. You can undo a mistake without touching the database.</p>

      {batches.length === 0 ? (
        <section className="empty">
          <h2>No imports yet</h2>
          <p>Imports of students and scores will be listed here.</p>
        </section>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>When</th><th>File</th><th>Added</th><th>By</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {batches.map((b) => {
                const kind = b._count.students > 0 ? "students" : "marks";
                const count = b._count.students || b._count.results;
                const undoable = b.status === "COMPLETED" && count > 0;
                return (
                  <tr key={b.id}>
                    <td>{when(b.createdAt)}</td>
                    <td>{b.fileName}</td>
                    <td>{count > 0 ? `${count} ${kind}` : <span className="muted">Nothing remaining</span>}</td>
                    <td>{b.user.name}</td>
                    <td>{b.status === "UNDONE" ? "Undone" : "Done"}</td>
                    <td>{undoable && <UndoForm id={b.id} kind={kind} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        Student imports made before this page existed cannot be undone here. &ldquo;Nothing remaining&rdquo; means later imports have replaced every mark from that file.
      </p>
    </>
  );
}
