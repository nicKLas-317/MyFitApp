import { useId } from 'react';
import { useWidth } from './useWidth';
import { formatDecimal } from '../session/format';

/**
 * Barres empilées minimales en SVG (§19.10) : une barre par semaine, la part principale en plein et la part
 * indirecte en plus clair au-dessus. Couleur du groupe (`--group-color`), jamais une couleur de statut.
 * Moyenne (version 1.34.0) : ligne horizontale en pointillés, étiquetée dans une bande au-dessus des barres (un trait
 * pointillé puis « Moyenne : 9,2 »), pour ne jamais recouvrir une barre ni un total. Ordre de dessin : barres, moyenne,
 * puis étiquettes, détourées de la couleur du fond : la ligne s'interrompt sous un total qu'elle traverse.
 * Semaine en cours (`current`, la dernière barre) : mêmes teintes que les autres semaines (direct plein, indirect clair),
 * entourée d'un contour en pointillés à la couleur du groupe, à `OUTLINE_GAP` px de la barre, et « en cours » sous la
 * date, son total au-dessus du contour (version 1.49.2 : en 1.34.0, plus transparente, elle ressemblait à une barre
 * d'indirect). Version 1.56.0 : le contour est dessiné même quand la semaine en cours est vide (un cadre bas, posé sur
 * l'axe), et la dernière date est alignée sur le bord droit de sa colonne : avant, sans barre ni contour, « 23 nov. en
 * cours » se lisait sous la barre de la semaine précédente.
 * Version 1.60.0 : une troisième part (`other`, activités confirmées et cardio des jambes), hachurée dans la couleur du
 * groupe avec un contour, empilée au-dessus du direct et de l'indirect ; le total au-dessus de la barre la comprend.
 */
export interface BarDatum {
  /** Libellé court de l'abscisse (« 5 oct. »). */
  label: string;
  /** Part pleine. */
  main: number;
  /** Part claire, empilée au-dessus. */
  extra: number;
  /** Part hachurée, empilée en haut (activités et cardio, version 1.60.0). */
  other?: number;
}

interface Props {
  data: readonly BarDatum[];
  /** Libellé accessible. */
  label: string;
  /** Moyenne à tracer en pointillés ; aucune ligne sans elle. */
  average?: number | null;
  /** La dernière barre est la semaine en cours (pas encore terminée). */
  current?: boolean;
  testId?: string;
}

const H = 168;
const M = { top: 24, right: 8, bottom: 24, left: 8 };
/** Bande de l'étiquette de la moyenne, au-dessus des totaux. */
const LEGEND = 20;
/** Ligne « en cours » sous la date de la semaine en cours. */
const LINE = 16;
/** Largeur minimale d'une colonne pour écrire le total de chaque barre ; en dessous, une barre sur deux. */
const TOTAL_SLOT = 28;
/** Écart entre la barre de la semaine en cours et son contour en pointillés (version 1.49.2). */
const OUTLINE_GAP = 2.5;
/** Hauteur du contour d'une semaine en cours encore vide (version 1.56.0). */
const EMPTY_OUTLINE = 6;
const fmt = formatDecimal;

export function BarChart({ data, label, average = null, current = false, testId }: Props) {
  // Dessin à l'échelle 1 (largeur réelle) : les étiquettes gardent leur taille de police, 13 px.
  const [ref, W] = useWidth<SVGSVGElement>(320);
  const hatch = `hatch-${useId().replace(/:/g, '')}`;
  if (data.length === 0) return null;
  const sum = (d: BarDatum) => d.main + d.extra + (d.other ?? 0);
  const top = average === null ? 0 : LEGEND;
  const bottom = M.bottom + (current ? LINE : 0);
  const height = H + top + (current ? LINE : 0);
  const max = Math.max(1, average ?? 0, ...data.map(sum));
  const slot = (W - M.left - M.right) / data.length;
  // Peu de semaines (début de l'historique, version 1.34.0) : barres plafonnées à 32 px, centrées dans leur colonne.
  const width = Math.min(32, Math.max(4, slot * 0.7));
  const h = (v: number) => (v / max) * (H - M.top - M.bottom);
  const base = height - bottom;
  // Libellés de l'abscisse : la première, la dernière et une sur quatre, pour rester lisible sur un téléphone ; avec
  // peu de semaines (colonnes d'au moins 64 px), toutes, centrées sous leur barre. Une date intermédiaire à moins de 3
  // colonnes de la dernière (alignée à droite) n'est pas affichée : 11 semaines, « 26 oct. » collée à « 9 nov. » (1.38.0).
  const roomy = slot >= 64;
  const last = data.length - 1;
  const shown = (i: number) => roomy || i === 0 || i === last || (i % 4 === 0 && last - i >= 3);
  const anchor = (i: number) => (roomy ? 'middle' : i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle');
  // Totaux au-dessus des barres : tous si la place le permet, sinon un sur deux (et le dernier), sans chevauchement.
  const totalShown = (i: number) => slot >= TOTAL_SLOT || i % 2 === (data.length - 1) % 2;
  const xOf = (i: number) => M.left + i * slot + (slot - width) / 2;
  return (
    <svg
      ref={ref}
      className="chart bar-chart"
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={label}
      data-testid={testId}
      data-bars={data.length}
      data-average={average === null ? undefined : average.toFixed(2)}
    >
      <defs>
        {/* Hachures de la part « activités et cardio » : traits obliques de la couleur du groupe (version 1.60.0). */}
        <pattern id={hatch} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
          <rect className="bar-hatch-stroke" width={2.5} height={6} />
        </pattern>
      </defs>
      <line className="chart-axis" x1={M.left} y1={base} x2={W - M.right} y2={base} />
      {data.map((d, i) => {
        const x = xOf(i);
        const other = d.other ?? 0;
        const total = sum(d);
        const now = current && i === data.length - 1;
        return (
          <g key={i} data-main={d.main} data-extra={d.extra} data-other={other} data-current={now || undefined}>
            {d.main > 0 && <rect className="bar-main" x={x} y={base - h(d.main)} width={width} height={h(d.main)} rx={2} />}
            {d.extra > 0 && <rect className="bar-extra" x={x} y={base - h(d.main + d.extra)} width={width} height={h(d.extra)} rx={2} />}
            {other > 0 && (
              <rect className="bar-other" x={x + 0.75} y={base - h(total) + 0.75} width={width - 1.5} height={Math.max(0, h(other) - 1.5)} rx={2} fill={`url(#${hatch})`} />
            )}
            {now && (
              <rect
                className="bar-outline"
                x={x - OUTLINE_GAP}
                y={base - Math.max(h(total), EMPTY_OUTLINE) - OUTLINE_GAP}
                width={width + 2 * OUTLINE_GAP}
                height={Math.max(h(total), EMPTY_OUTLINE) + OUTLINE_GAP}
                rx={3}
                data-empty={total > 0 ? undefined : true}
              />
            )}
          </g>
        );
      })}
      {average !== null && (
        <g data-testid="chart-average">
          <line className="chart-baseline" x1={M.left} y1={base - h(average)} x2={W - M.right} y2={base - h(average)} />
          <line className="chart-baseline" x1={M.left} y1={LEGEND / 2} x2={M.left + 16} y2={LEGEND / 2} />
          <text className="chart-label" x={M.left + 22} y={LEGEND / 2 + 4}>
            Moyenne : {fmt(average)}
          </text>
        </g>
      )}
      {data.map((d, i) => {
        const total = sum(d);
        const now = current && i === data.length - 1;
        // Dernière date alignée à droite : sur le bord droit de sa barre (ou de son contour), pas sur son milieu.
        const x = xOf(i) + width / 2;
        const xText = anchor(i) === 'end' ? xOf(i) + width + (now ? OUTLINE_GAP : 0) : x;
        return (
          <g key={i} data-labels={i}>
            {total > 0 && totalShown(i) && (
              <text className="chart-label chart-halo" x={x} y={base - h(total) - (now ? OUTLINE_GAP + 6 : 4)} textAnchor="middle" data-total>
                {fmt(total)}
              </text>
            )}
            {shown(i) && (
              <text className="chart-label" x={xText} y={base + M.bottom - 4} textAnchor={anchor(i)} data-date>
                {d.label}
              </text>
            )}
            {now && (
              <text className="chart-label" x={xText} y={height - 4} textAnchor={anchor(i)} data-testid="bar-current">
                en cours
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
