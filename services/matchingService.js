const computeMatchScore = (a, b) => {
  let score = 0;
  if (a.category && b.category && a.category.toLowerCase() === b.category.toLowerCase()) {
    score += 40;
  }
  if (
    a.locationName &&
    b.locationName &&
    a.locationName.toLowerCase().includes(b.locationName.toLowerCase().slice(0, 8))
  ) {
    score += 25;
  }
  const wordsA = new Set(
    String(`${a.title} ${a.description}`)
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2)
  );
  const wordsB = new Set(
    String(`${b.title} ${b.description}`)
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2)
  );
  let overlap = 0;
  wordsA.forEach((w) => {
    if (wordsB.has(w)) overlap += 1;
  });
  score += Math.min(35, overlap * 10);
  return score;
};

const findItemMatches = async (item, ItemModel, { limit = 30, minScore = 30, topN = 5 } = {}) => {
  const oppositeType = item.type === 'lost' ? 'found' : 'lost';
  const candidates = await ItemModel.find({
    _id: { $ne: item._id },
    type: oppositeType,
    status: { $nin: ['returned', 'archived'] }
  }).limit(limit);

  const matches = candidates
    .map((cand) => ({ item: cand, score: computeMatchScore(item, cand) }))
    .filter((m) => m.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);

  const formattedMatches = matches.map((m) => ({
    id: m.item._id,
    title: m.item.title,
    type: m.item.type,
    locationName: m.item.locationName,
    score: m.score
  }));

  return { matches, formattedMatches };
};

const tokenize = (str = '') =>
  String(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);

const evaluateProofAnswers = (questions = [], submittedAnswers = []) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    const score = submittedAnswers.length > 0 ? 50 : 0;
    return {
      score,
      evaluated: submittedAnswers.map((a) => ({
        question: a.question || 'Proof Question',
        answer: a.answer || '',
        expectedAnswer: '',
        matched: false
      }))
    };
  }

  let matchedCount = 0;
  const evaluated = questions.map((q, idx) => {
    const sub =
      submittedAnswers.find(
        (s) => String(s.question || '').trim() === String(q.question || '').trim()
      ) ||
      submittedAnswers[idx] ||
      {};
    const given = String(sub.answer || '').trim();
    const expected = String(q.expectedAnswer || '').trim();

    const givenTokens = new Set(tokenize(given));
    const expectedTokens = tokenize(expected);

    let isMatched = false;
    if (given && expected) {
      if (given.toLowerCase() === expected.toLowerCase()) {
        isMatched = true;
      } else if (expectedTokens.length > 0) {
        const hits = expectedTokens.filter((t) => givenTokens.has(t)).length;
        isMatched = hits / expectedTokens.length >= 0.5;
      }
    }

    if (isMatched) matchedCount += 1;

    return {
      question: q.question,
      answer: given,
      expectedAnswer: expected,
      matched: isMatched
    };
  });

  const score = Math.round((matchedCount / questions.length) * 100);
  return { score, evaluated };
};

module.exports = {
  computeMatchScore,
  findItemMatches,
  tokenize,
  evaluateProofAnswers
};
