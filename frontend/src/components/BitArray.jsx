/** bits: string of 0/1. marked: positions used by the email being looked at. */
export default function BitArray({ bits, marked = [] }) {
  const mine = new Set(marked);
  return (
    <ol className={`bits ${bits.length > 400 ? 'dense' : ''}`} aria-label={`Bit array of ${bits.length} bits`}>
      {[...bits].map((bit, i) => (
        <li key={i} className={`${bit === '1' ? 'on' : ''} ${mine.has(i) ? 'mine' : ''}`}
          title={`Bit ${i} is ${bit}${mine.has(i) ? ', used by this email' : ''}`}>
          {bit}
        </li>
      ))}
    </ol>
  );
}
