// StalkMoney V2.24 – legacy deep link; use separate staff portal.
import { redirect } from "next/navigation";
export default function LegacyStaffRedirect() { redirect("/staff/developer"); }
