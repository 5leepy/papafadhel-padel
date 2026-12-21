import { fetchHomeData } from "@/lib/supabase";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const {
    sessions,
    players,
    allTimeStandings,
    sessionSummaries,
    playerMatchCounts,
  } = await fetchHomeData();

  return (
    <HomeClient
      initialSessions={sessions}
      initialPlayers={players}
      initialAllTimeStandings={allTimeStandings}
      initialSessionSummaries={sessionSummaries}
      initialPlayerMatchCounts={playerMatchCounts}
    />
  );
}
