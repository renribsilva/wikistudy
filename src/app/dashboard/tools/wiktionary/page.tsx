import { getOptionalUser } from "@/app/lib/authorization/dal";
import WiktionaryClient from "@/components/tsx/routes/dashboard/tools/wiktionary/wiktionary-client";

export default async function WiktionaryPage() {
  const user = await getOptionalUser();

  return <WiktionaryClient isAdmin={user?.role === "admin"} />;
}
