(() => {
  'use strict';
  const startsWithPec = text => typeof text === 'string' && /^PEC[ 0-9]/i.test(text);
  const isPec = vote => startsWithPec(vote.description) ||
    (Array.isArray(vote.objects) && vote.objects.some(object => startsWithPec(object?.title)));

  function pick(votes, isSafeId) {
    return (Array.isArray(votes) ? votes : [])
      .filter(vote => vote && typeof vote === 'object' && !Array.isArray(vote) && isSafeId(vote.id))
      .sort((a, b) => Number(isPec(b)) - Number(isPec(a)) ||
        String(b.date || '').localeCompare(String(a.date || '')) || a.id.localeCompare(b.id))
      .slice(0, 3);
  }

  const shouldAutoplay = ({hovered, focused, hidden, reducedMotion, count}) =>
    count >= 2 && !hovered && !focused && !hidden && !reducedMotion;

  globalThis.ClareiaKeyVotes = {pick, shouldAutoplay};
})();
