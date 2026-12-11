/**
 * Jira Cloud Basic auth needs Base64("email:api_token"); anything else is treated
 * as anonymous and Jira answers 404 "No project could be found with key ...".
 * Normalises process.env.JIRA_TOKEN before config is read, so the secret may hold:
 *   - "email:api_token" (plain)          -> encoded
 *   - Base64("email:api_token")          -> kept
 *   - raw "ATATT..." with JIRA_EMAIL set -> encoded
 * A leading "Basic ", quotes and whitespace are stripped.
 */
export function normalizeJiraToken(env: NodeJS.ProcessEnv = process.env) {
  const encode = (value: string) => Buffer.from(value, 'utf8').toString('base64');
  const raw = (env.JIRA_TOKEN ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^Basic\s+/i, '')
    .trim();

  if (raw.includes('@') && raw.includes(':')) {
    env.JIRA_TOKEN = encode(raw);
    return;
  }

  const apiToken = env.JIRA_API_TOKEN?.trim() || (raw.startsWith('ATATT') ? raw : '');
  if ((!raw || raw.startsWith('ATATT')) && env.JIRA_EMAIL && apiToken) {
    env.JIRA_TOKEN = encode(`${env.JIRA_EMAIL.trim()}:${apiToken}`);
    return;
  }

  if (raw) {
    env.JIRA_TOKEN = raw;
  }
}
