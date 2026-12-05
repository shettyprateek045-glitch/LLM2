export interface TermFrequency {
  text: string;
  count: number;
  sharePercent: number;
}

export interface WordFrequencyAnalysis {
  terms: TermFrequency[];
  totalTokens: number;
  significantTokens: number;
  uniqueSignificantTerms: number;
}

const STOP_WORDS = new Set<string>([
  'about', 'above', 'across', 'after', 'again', 'against', 'all', 'almost',
  'alone', 'along', 'already', 'also', 'although', 'always', 'among', 'and',
  'another', 'any', 'anyone', 'anything', 'are', 'around', 'because', 'been',
  'before', 'being', 'below', 'between', 'both', 'but', 'can', 'cannot',
  'could', 'did', 'does', 'doing', 'done', 'down', 'during', 'each', 'either',
  'else', 'even', 'ever', 'every', 'few', 'first', 'for', 'from', 'further',
  'get', 'gets', 'getting', 'got', 'had', 'has', 'have', 'having', 'her',
  'here', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'however', 'into',
  'its', 'itself', 'just', 'keep', 'last', 'least', 'less', 'let', 'like',
  'likely', 'made', 'make', 'makes', 'many', 'may', 'might', 'more', 'most',
  'mostly', 'much', 'must', 'near', 'need', 'needs', 'neither', 'never', 'new',
  'next', 'non', 'none', 'nor', 'not', 'now', 'off', 'often', 'once', 'one',
  'only', 'onto', 'other', 'others', 'our', 'ours', 'out', 'outside', 'over',
  'own', 'part', 'per', 'perhaps', 'put', 'quite', 'rather', 'really', 'same',
  'see', 'seem', 'seemed', 'seems', 'several', 'shall', 'she', 'should',
  'since', 'some', 'someone', 'something', 'sometimes', 'still', 'such',
  'take', 'taken', 'takes', 'than', 'that', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'therefore', 'these', 'they', 'thing',
  'things', 'this', 'those', 'though', 'three', 'through', 'throughout',
  'thus', 'time', 'times', 'today', 'together', 'too', 'toward', 'towards',
  'two', 'under', 'until', 'upon', 'use', 'used', 'using', 'very', 'via',
  'want', 'was', 'way', 'ways', 'well', 'were', 'what', 'when', 'where',
  'whether', 'which', 'while', 'who', 'whom', 'whose', 'why', 'will', 'with',
  'within', 'without', 'would', 'year', 'years', 'yet', 'you', 'your', 'yours',
]);

export function analyzeWordFrequencies(
  text: string,
  maxTerms = 60
): WordFrequencyAnalysis {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\u2018\u2019']/g, "'")
    .toLowerCase();

  const rawTokens = cleaned.match(/[a-z][a-z0-9'-]{1,}/g) ?? [];
  const counts = new Map<string, number>();
  let significantTokens = 0;

  for (const raw of rawTokens) {
    const normalized = raw
      .replace(/^['-]+|['-]+$/g, '')
      .replace(/'s$/g, '');

    if (normalized.length < 3) continue;
    if (/^\d+$/.test(normalized)) continue;
    if (STOP_WORDS.has(normalized)) continue;

    significantTokens += 1;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxTerms)
    .map(([term, count]) => ({
      text: term,
      count,
      sharePercent:
        significantTokens > 0
          ? Number(((count / significantTokens) * 100).toFixed(1))
          : 0,
    }));

  return {
    terms: sorted,
    totalTokens: rawTokens.length,
    significantTokens,
    uniqueSignificantTerms: counts.size,
  };
}
