import { useEffect, useState } from 'react';

const INLINE_LIMIT = 1600;
const PAGE_SIZE = 1000;
const SAMPLE_BUCKETS = 400;

function sampleBits(bits, mine) {
  const bucketCount = Math.min(SAMPLE_BUCKETS, bits.length);
  const buckets = [];
  for (let b = 0; b < bucketCount; b++) {
    const start = Math.floor((b * bits.length) / bucketCount);
    const end = Math.floor(((b + 1) * bits.length) / bucketCount);
    let setCount = 0;
    let hasMine = false;
    for (let i = start; i < end; i++) {
      if (bits[i] === '1') setCount += 1;
      if (!hasMine && mine.has(i)) hasMine = true;
    }
    buckets.push({ start, end, count: end - start, setCount, hasMine });
  }
  return buckets;
}

/** bits: string of 0/1. marked: positions used by the email being looked at. */
export default function BitArray({ bits, marked = [] }) {
  const [mode, setMode] = useState('paginated');
  const [page, setPage] = useState(0);

  const isLarge = bits.length > INLINE_LIMIT;
  const totalPages = Math.max(1, Math.ceil(bits.length / PAGE_SIZE));

  useEffect(() => {
    if (page >= totalPages) setPage(0);
  }, [page, totalPages]);

  const mine = new Set(marked);

  if (!isLarge) {
    return (
      <ol className={`bits ${bits.length > 400 ? 'dense' : ''}`} aria-label={`Bit array of ${bits.length} bits`}>
        {[...bits].map((bit, i) => (
          <li
            key={i}
            className={`${bit === '1' ? 'on' : ''} ${mine.has(i) ? 'mine' : ''}`}
            title={`Bit ${i} is ${bit}${mine.has(i) ? ', used by this email' : ''}`}
          >
            {bit}
          </li>
        ))}
      </ol>
    );
  }

  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, bits.length);
  const slice = bits.slice(start, end);
  const markedPages = [...new Set(marked.map((pos) => Math.floor(pos / PAGE_SIZE)))].sort((a, b) => a - b);
  const buckets = mode === 'sampled' ? sampleBits(bits, mine) : null;

  return (
    <div className="bits-wrap">
      <div className="bits-toolbar">
        <div className="bits-mode" role="group" aria-label="Bit array view mode">
          <button
            type="button"
            className={mode === 'paginated' ? 'active' : ''}
            onClick={() => setMode('paginated')}
          >
            Paginated
          </button>
          <button
            type="button"
            className={mode === 'sampled' ? 'active' : ''}
            onClick={() => setMode('sampled')}
          >
            Sampled
          </button>
        </div>

        {mode === 'paginated' ? (
          <div className="bits-nav">
            <span className="bits-range">
              Bits {start.toLocaleString()}–{(end - 1).toLocaleString()} of {bits.length.toLocaleString()} (Page {page + 1}/{totalPages})
            </span>
            <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
              Prev
            </button>
            <button type="button" onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>
              Next
            </button>
            {markedPages.length > 0 && (
              <span className="bits-jumps">
                Marked:
                {markedPages.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={p === page ? 'active' : ''}
                    onClick={() => setPage(p)}
                  >
                    p.{p + 1}
                  </button>
                ))}
              </span>
            )}
          </div>
        ) : (
          <span className="bits-range">
            Sampled into {buckets.length} buckets (~{Math.ceil(bits.length / buckets.length)} bits/cell)
          </span>
        )}
      </div>

      {mode === 'paginated' ? (
        <ol className="bits dense" aria-label={`Bits ${start} to ${end - 1} of ${bits.length}`}>
          {[...slice].map((bit, offset) => {
            const i = start + offset;
            return (
              <li
                key={i}
                className={`${bit === '1' ? 'on' : ''} ${mine.has(i) ? 'mine' : ''}`}
                title={`Bit ${i} is ${bit}${mine.has(i) ? ', used by this email' : ''}`}
              >
                {bit}
              </li>
            );
          })}
        </ol>
      ) : (
        <ol className="bits dense sampled" aria-label={`Sampled bit array of ${bits.length} bits`}>
          {buckets.map((bucket, idx) => {
            const ratio = bucket.setCount / bucket.count;
            return (
              <li
                key={idx}
                className={`${bucket.setCount > 0 ? 'on' : ''} ${bucket.hasMine ? 'mine' : ''}`}
                style={!bucket.hasMine && bucket.setCount > 0 ? { opacity: 0.35 + 0.65 * ratio } : undefined}
                title={`Bits ${bucket.start}–${bucket.end - 1}: ${bucket.setCount}/${bucket.count} set${bucket.hasMine ? ' (includes marked bit)' : ''}`}
              />
            );
          })}
        </ol>
      )}
    </div>
  );
}
