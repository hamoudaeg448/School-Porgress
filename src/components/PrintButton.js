"use client";

export default function PrintButton({ label = "Print or save as PDF" }) {
  return <button type="button" onClick={() => window.print()}>{label}</button>;
}
