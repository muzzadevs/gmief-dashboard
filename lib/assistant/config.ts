export type AssistantConfig = {
  geminiApiKey: string | null;
  geminiModel: string;
  maxSteps: number;
  maxModelCalls: number;
  maxSqlQueries: number;
  maxSqlRetries: number;
  maxResultRows: number;
  maxOutputTokens: number;
  queryTimeoutMs: number;
  modelTimeoutMs: number;
};

function positiveInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAssistantConfig(): AssistantConfig {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || null,
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    maxSteps: positiveInt("AI_MAX_STEPS", 16),
    maxModelCalls: positiveInt("AI_MAX_MODEL_CALLS", 24),
    maxSqlQueries: positiveInt("AI_MAX_SQL_QUERIES", 32),
    maxSqlRetries: positiveInt("AI_MAX_SQL_RETRIES", 3),
    maxResultRows: positiveInt("AI_MAX_RESULT_ROWS", 1_000),
    maxOutputTokens: positiveInt("AI_MAX_OUTPUT_TOKENS", 8192),
    queryTimeoutMs: positiveInt("AI_QUERY_TIMEOUT_MS", 30_000),
    modelTimeoutMs: positiveInt("AI_MODEL_TIMEOUT_MS", 60_000),
  };
}
