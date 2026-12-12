export const number = (n) => n.toLocaleString('en-US');
export const percent = (n) => `${(n * 100).toFixed(2)}%`;

export function Message({ kind = 'info', children }) {
  return (
    <p className={`message ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
