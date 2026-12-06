import './system.css';

const bar = (w: number | string, h = 12, extra?: React.CSSProperties) => (
  <span className="sys-sk" style={{ width: typeof w === 'number' ? `${w}%` : w, height: h, ...extra }} />
);

/** Three venue cards: photo, title, area, pill + price. */
export function HomeGridSkeleton({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <div className="g-grid" aria-busy aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="sys-skcard">
          {bar('100%', 164, { borderRadius: 8 })}
          {bar(75 - (i % 2) * 8, 16, { marginTop: 14 })}
          {bar(50 - (i % 3) * 5, 12, { marginTop: 8 })}
          <div className="sys-skrow">
            {bar(i === 1 ? 36 : 31, 24, { borderRadius: 999 })}
            {bar(18, 16)}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Floor canvas with chips, a room-detail panel, and the booking summary card. */
export function VenueSkeleton({ label }: { label: string }) {
  return (
    <div className="g-wrap g-venue" aria-busy aria-label={label}>
      <div className="sys-skcard sys-skvenue">
        <div className="sys-skrow" style={{ marginTop: 0 }}>
          <div style={{ display: 'flex', gap: 8, flex: 1 }}>
            {bar(84, 26, { borderRadius: 999, width: 84 })}
            {bar(96, 26, { borderRadius: 999, width: 96 })}
            {bar(82, 26, { borderRadius: 999, width: 82 })}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {bar(28, 26, { width: 28, borderRadius: 6 })}
            {bar(28, 26, { width: 28, borderRadius: 6 })}
          </div>
        </div>
        <div className="sys-skcanvas">
          <span className="sys-sk" style={{ left: '4%', top: '6%', width: '18%', height: '24%' }} />
          <span className="sys-sk" style={{ left: '24%', top: '6%', width: '17%', height: '24%' }} />
          <span className="sys-sk" style={{ left: '43%', top: '6%', width: '17%', height: '24%' }} />
          <span className="sys-sk" style={{ left: '20%', top: '36%', width: '21%', height: '29%' }} />
          <span className="sys-sk" style={{ left: '43%', top: '36%', width: '17%', height: '29%' }} />
          {[4, 24, 43].map((l) => (
            <span key={l} className="sys-sk" style={{ left: `${l}%`, top: '72%', width: '17%', height: '19%', borderRadius: 999 }} />
          ))}
          <span className="sys-sk" style={{ left: '63%', top: '70%', width: '33%', height: '23%' }} />
          <div className="sys-skpanel">
            {bar(45, 12)}
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
              {bar(48, 48, { borderRadius: 6 })}
              {bar(48, 48, { borderRadius: 6 })}
            </div>
            {bar(30, 10, { marginTop: 18 })}
          </div>
        </div>
      </div>
      <div className="sys-skcard sys-sksum">
        {bar(75, 18)}
        {bar(50, 12, { marginTop: 8 })}
        {bar('100%', 72, { marginTop: 16, borderRadius: 8 })}
        <div className="sys-skrow" style={{ marginTop: 20 }}>{bar(33, 12)}{bar(24, 12)}</div>
        <div className="sys-skrow" style={{ marginTop: 10 }}>{bar(28, 12)}{bar(19, 12)}</div>
        <hr />
        <div className="sys-skrow" style={{ marginTop: 0 }}>{bar(24, 16)}{bar(29, 16)}</div>
        {bar('100%', 38, { marginTop: 'auto', borderRadius: 8 })}
      </div>
    </div>
  );
}

/** Table rows: reference, business, type, SLA pill, action button. */
export function TableSkeletonRows({ rows = 5, cols }: { rows?: number; cols: number }) {
  const widths = [[70, 80, 60, 50, 66], [70, 66, 50, 58, 66], [70, 88, 60, 50, 66], [70, 72, 50, 58, 66]];
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="sys-sktr" aria-hidden>
          {Array.from({ length: cols }, (_, c) => {
            const last = c === cols - 1;
            const pill = c === cols - 2;
            const w = widths[r % 4][Math.min(c, 4)];
            return (
              <td key={c} style={last ? { textAlign: 'right' } : undefined}>
                {last
                  ? bar(82, 26, { width: 82, borderRadius: 6, display: 'inline-block' })
                  : bar(pill ? 70 : w, pill ? 20 : 12, pill ? { borderRadius: 999, maxWidth: 82 } : { maxWidth: 180 })}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
