// Generous speech matching for five-year-olds. Kept out of React so tests
// (and both the web and native listen paths) share one scoring function.

export function normWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

/** Generous matching — a 5-year-old is never told "wrong" for a close try. */
export function speechMatches(heard: string, target: string, tolerance: number): boolean {
  const h = normWords(heard);
  const t = normWords(target);
  if (!t.length || !h.length) return false;
  if (t.length === 1) {
    const best = Math.min(...h.map((w) => levenshtein(w, t[0])));
    const allow = tolerance >= 2 ? 0 : tolerance === 1 ? 1 : 2;
    return best <= allow;
  }
  const hit = t.filter((tw) => h.some((hw) => levenshtein(hw, tw) <= (tolerance === 2 ? 0 : 1)));
  if (tolerance === 2) return hit.length === t.length;
  return hit.length >= Math.max(1, t.length - 1);
}
