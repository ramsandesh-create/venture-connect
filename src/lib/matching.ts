// Pure matching algorithm (client-safe, used by both UI sort + server fns)
export interface StartupCriteria {
  stage: string;
  askAmount: number;
  sector: string;
}

export interface InvestorCriteria {
  stagesFocus: string[];
  ticketSizeMin: number;
  ticketSizeMax: number;
  sectorsFocus: string[];
}

export function calculateMatchScore(s: StartupCriteria, i: InvestorCriteria): number {
  let score = 0;
  if (i.stagesFocus.map((x) => x.toLowerCase()).includes(s.stage.toLowerCase())) score += 40;
  if (s.askAmount >= i.ticketSizeMin && s.askAmount <= i.ticketSizeMax) score += 30;
  else if (s.askAmount * 0.2 >= i.ticketSizeMin && s.askAmount * 0.2 <= i.ticketSizeMax) score += 15;
  if (i.sectorsFocus.map((x) => x.toLowerCase()).includes(s.sector.toLowerCase())) score += 20;
  return score;
}

export const SECTORS = [
  "FinTech", "HealthTech", "AI/ML", "Climate", "SaaS", "Consumer", "DeepTech",
  "Robotics", "Biotech", "Crypto", "Marketplace", "DevTools",
];
export const STAGES = ["Pre-Seed", "Seed", "Series A", "Series B", "Series C+"];
