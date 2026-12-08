/**
 * StalkMoney logo pieces. Each piece ships in two colourways and CSS shows the right one:
 *   on-dark  – white "stalk" + lime "money" (original)
 *   on-light – ink "stalk" + deeper lime "money" (readable on light themes)
 * Files: public/brand/stalkmoney-{icon,wordmark,logo}-on-{dark,light}.png
 */
type Piece = "icon" | "wordmark" | "logo";

export function BrandPiece({ piece, className = "", height }: { piece: Piece; className?: string; height?: number }) {
  const style = height ? { height, width: "auto" } : undefined;
  return (
    <span className={`brand-piece brand-piece--${piece} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static brand asset, no optimisation needed */}
      <img className="brand-on-dark" src={`/brand/stalkmoney-${piece}-on-dark.png`} alt={piece === "icon" ? "" : "StalkMoney"} style={style} draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-on-light" src={`/brand/stalkmoney-${piece}-on-light.png`} alt="" aria-hidden="true" style={style} draggable={false} />
    </span>
  );
}
