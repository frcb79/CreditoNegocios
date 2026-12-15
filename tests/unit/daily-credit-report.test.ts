import { priorMexicoDate,renderDailyCreditReport } from "../../server/dailyCreditReportRender";
test("uses previous completed Mexico City day across UTC midnight",()=>{
  expect(priorMexicoDate(new Date("2026-12-16T05:59:59Z"))).toBe("2026-12-14");
  expect(priorMexicoDate(new Date("2026-12-16T06:05:00Z"))).toBe("2026-12-15");
});
test("reports an empty day and escapes user-supplied names",()=>{
  expect(renderDailyCreditReport("2026-12-15",[]).text).toContain("No hubo nuevas solicitudes");
  const result=renderDailyCreditReport("2026-12-15",[{id:"s",client:"<script>",product:"Simple",amount:"500",broker:"B",master:"M",captured_by:"A",local_time:"08:00"}]);
  expect(result.html).toContain("&lt;script&gt;");
  expect(result.html).not.toContain("<script>");
});
