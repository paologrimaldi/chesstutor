export const env = {
  get model() { return process.env.TUTOR_MODEL || "claude-opus-5-6"; },
  get monthlyLimit() {
    const n = Number(process.env.MONTHLY_AI_LIMIT_USD || 30);
    return Number.isFinite(n) && n >= 0 ? n : 30;
  },
  get stockfishPath() { return process.env.STOCKFISH_PATH || null; },
  get maiaCommand() { return process.env.MAIA_COMMAND || null; },
  get databaseUrl() { return process.env.DATABASE_URL || null; },
  get dataDir() { return process.env.CHESS_TUTOR_DATA || ".data"; },
};
