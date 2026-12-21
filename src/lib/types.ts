export type SessionMode = "americano" | "mexicano";
export type SessionStatus = "active" | "completed";
export type PlayerSessionStatus = "active" | "paused" | "left";
export type MatchStatus = "playing" | "completed";

export interface Player {
  id: string;
  name: string;
  avatar_color: string;
  created_at: string;
}

export interface Session {
  id: string;
  code: string;
  title: string;
  played_at: string;
  mode: SessionMode;
  target_points: number;
  courts_count: number;
  status: SessionStatus;
  completed_at: string | null;
  created_at: string;
}

export interface SessionPlayer {
  id: string;
  session_id: string;
  player_id: string;
  status: PlayerSessionStatus;
  joined_at_round: number;
  created_at: string;
  player?: Player;
}

export interface Match {
  id: string;
  session_id: string;
  round_number: number;
  court_number: number;
  team_a_p1: string;
  team_a_p2: string;
  team_b_p1: string;
  team_b_p2: string;
  score_a: number;
  score_b: number;
  status: MatchStatus;
  created_at: string;
  completed_at: string | null;
}

export interface ProposedLineup {
  teamA: [string, string];
  teamB: [string, string];
  penalty: number;
  signature: string;
}

export interface PlayerStanding {
  playerId: string;
  name: string;
  avatarColor: string;
  status: PlayerSessionStatus;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  avgPoints: number;
  winRate: number;
  isMvpEligible: boolean;
  isMvp: boolean;
}

export interface AllTimeStanding {
  playerId: string;
  name: string;
  avatarColor: string;
  sessionsPlayed: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  totalPoints: number;
  avgPoints: number;
  winRate: number;
  mvpCount: number;
}

export interface SessionSummary {
  sessionId: string;
  playerCount: number;
  completedRounds: number;
  mvpName: string | null;
  mvpAvgPoints: number | null;
}
