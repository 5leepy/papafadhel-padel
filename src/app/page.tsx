import { fetchHomeData } from "@/lib/supabase";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { sessions, players, sessionPlayers, matches } = await fetchHomeData();

  return (
    <HomeClient
      initialSessions={sessions}
      initialPlayers={players}
      initialSessionPlayers={sessionPlayers}
      initialMatches={matches}
    />
  );
}
