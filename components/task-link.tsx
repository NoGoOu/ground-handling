import Link from "next/link";
import type { ReactNode } from "react";

/** The way to a task's page; only its content for those who may not open the task (docs/spec/jogosultsag.md). */
export function TaskLink({ taskId, canOpen, className, title, children }: { taskId: string; canOpen: boolean; className?: string; title?: string; children: ReactNode }) {
  if (!canOpen) return <span className={className?.replace(/\s*(text-sky-700|hover:underline)/g, "")}>{children}</span>;
  return (
    <Link href={`/tasks/${taskId}`} title={title} className={className}>
      {children}
    </Link>
  );
}
