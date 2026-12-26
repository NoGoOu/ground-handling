import { loadSetup } from "@/lib/data/rule-setup";
import { canManageAirlines } from "@/lib/permissions";
import { writeWorkbook } from "@/lib/rule-sheets/workbook";
import { getCurrentUser } from "@/lib/session";
import { toLocalDate } from "@/lib/time";

// What is set now as an Excel file, to edit and read back
// (docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből").
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!canManageAirlines(user)) return new Response(null, { status: 404 });
  const { setup } = await loadSetup();
  return new Response(new Uint8Array(writeWorkbook(setup)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="legitarsasag-feladatok-${toLocalDate(new Date())}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
