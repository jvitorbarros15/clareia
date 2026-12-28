(() => {
  const words = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || [];

  function oneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
    if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function match(query, groups) {
    const terms = words(query).map(term => ({ term, fuzzy: /(?:\p{L}[^\p{L}]*){4}/u.test(term) }));
    if (!terms.length) return [];
    const ranked = Object.entries(groups).map(([label, items]) => {
      const hits = [];
      for (const item of items) {
        const tokens = words(item.text ?? item.label);
        let score = 0;
        for (const [i, { term, fuzzy }] of terms.entries()) {
          let best = Infinity;
          for (const token of tokens) {
            if (token === term) { best = 0; break; }
            if (token.startsWith(term)) { best = 1; continue; }
            if (best < 2 || !fuzzy) continue;
            const n = term.length;
            if (oneEdit(term, token) || (i === terms.length - 1 &&
              [n - 1, n, n + 1].some(length => length < token.length && oneEdit(term, token.slice(0, length))))) best = 2;
          }
          score += best;
          if (!Number.isFinite(score)) break;
        }
        if (Number.isFinite(score)) hits.push({ item, score });
      }
      hits.sort((a, b) => a.score - b.score || (a.item.name ?? a.item.label).localeCompare(b.item.name ?? b.item.label, 'pt-BR') || (b.item.ano ?? 0) - (a.item.ano ?? 0));
      return { label, hits };
    });
    const results = ranked.map(({ label }) => ({ label, items: [] }));
    let total = 0;
    for (let rank = 0; rank < 5 && total < 20; rank++) {
      for (const [i, { hits }] of ranked.entries()) {
        if (!hits[rank]) continue;
        results[i].items.push(hits[rank].item);
        if (++total === 20) break;
      }
    }
    return results.filter(group => group.items.length);
  }

  globalThis.ClareiaSearch = { match };
})();
