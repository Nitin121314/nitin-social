import { getUserConversations } from "@/server/queries/messages";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export default async function TestPage() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return <div>No session</div>;
    const convs = await getUserConversations(session.user.id);
    return <div>{JSON.stringify(convs)}</div>;
  } catch (err: any) {
    return <div>Error: {err.message}</div>;
  }
}
