const TICKS: [number, number, number, number][] = [[5, 19, 19, 5], [5, 5, 19, 19], [12, 3, 12, 21], [3, 12, 21, 12]]

export function TickBox({ ticks, seed = 0 }: { ticks: number; seed?: number }) {
  const j = (k: number) => (((seed * 7 + k * 13) % 5) - 2) * 0.7
  const paths = []
  for (let i = 0; i < Math.min(ticks, 4); i++) {
    const [x0, y0, x1, y1] = TICKS[i]
    paths.push(<path key={i} d={`M${(x0 + j(i)).toFixed(1)} ${(y0 + j(i + 1)).toFixed(1)} L${(x1 + j(i + 2)).toFixed(1)} ${(y1 + j(i + 3)).toFixed(1)}`} fill="none" />)
  }
  return <div className="pbox"><svg viewBox="0 0 24 24">{paths}</svg></div>
}

export function TickTrack({ ticks }: { ticks: number }) {
  return (
    <div className="boxes">
      {Array.from({ length: 10 }, (_, b) => (
        <TickBox key={b} ticks={Math.max(0, Math.min(4, ticks - b * 4))} seed={b + 3} />
      ))}
    </div>
  )
}
