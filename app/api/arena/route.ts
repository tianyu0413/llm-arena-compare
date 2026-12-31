import { getArenaSnapshot } from "@/lib/arenaRoute";

export const dynamic = "force-dynamic";

export function GET() {
  return getArenaSnapshot();
}
