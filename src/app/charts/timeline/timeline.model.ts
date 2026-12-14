/** A citation, as the data files carry it and the card prints it. */
export interface Source {
  readonly name: string;
  /** Who made the statement cited, when that is a person rather than the medium. */
  readonly author?: string;
  readonly link?: readonly string[];
  readonly date?: string;
  readonly media?: string;
  readonly comment?: string;
  /** What the source says, in Bulgarian, with any locator in a trailing `[…]`. */
  readonly quote?: string;
  /** Where the source is in another language: its own words, which `quote` translates. */
  readonly quoteOriginal?: string;
  /** Which endpoint the source supports. An item with neither on any source is imprecise. */
  readonly from?: { readonly date?: string };
  readonly to?: { readonly date?: string };
  /** `true` marks the source's `date` on the chart with a vertical line while its card is open. */
  readonly showOnChart?: boolean;
}

/** One bar. `value` is `[from, to]`; a `null` end is a tenure still running. */
export interface GanttItem {
  readonly name: string;
  readonly title?: string;
  readonly value: [string, string | null];
  readonly description?: string;
  readonly comment?: string;
  /** The capacity the post is held in, in the law's words: `служебен`, `и.ф.`, `и.д.`. */
  readonly status?: string;
  /** Overrides the colour `holderColors` gives `name`, for rows that are a deliberate scale. */
  readonly color?: string;
  /**
   * Moves the person that many palette slots on from the one their name hashes to,
   * to set them apart from a neighbour or when their colour reads badly. Every bar
   * of the person carries the same value.
   */
  readonly colorShift?: number;
  /** The election that returned a Народно събрание bar, hung on it at load. */
  election?: Election;
  readonly sources?: readonly Source[];
}

/** One list on the ballot of `public/data/elections.json`. */
export interface ElectionParty {
  readonly name: string;
  /** The short, stable name across the years (`ГЕРБ`, `БСП`). */
  readonly alias?: string;
  readonly votes: number;
  readonly percent: number;
  /** Absent for a list that won no seats. */
  readonly mandates?: number;
}

/** A citation in that data: a full URL, or a path on izboren-den's site. */
export interface ElectionSource {
  readonly name: string;
  readonly url: string;
}

/** One parliamentary election: a snapshot of izboren-den's ЦИК-derived data. */
export interface Election {
  readonly date: string;
  /** The ordinal of the assembly it returned: the join key to the bars. */
  readonly assembly: number;
  /** Turnout, per cent. */
  readonly activity: number;
  readonly metrics: { readonly parties: readonly ElectionParty[] };
  readonly sources: readonly ElectionSource[];
}

/** What the tooltip and the detail card read about a bar. */
export interface BarContent {
  /** Row, name and start day: the same person can hold the same office twice. */
  readonly id: string;
  readonly group: string;
  /** The capacity the post was held in, when the row sets it apart (`lightStatuses`). */
  readonly status?: string;
  readonly title?: string;
  /** The office-holder; empty for a rest-of-term stripe. */
  readonly name: string;
  readonly description?: string;
  readonly comment?: string;
  readonly sources?: readonly Source[];
  readonly election?: Election;
  /** The holder's portrait from `persons.json`, shown in the bar's tooltip and card; absent without one. */
  readonly photo?: string;
  /** „Снимка: …, CC BY 4.0“, the credit the photo's licence asks for; set with `photo`. */
  readonly photoCredit?: string;
  readonly from: number;
  readonly to: number;
}

/** One reading of a series as the card states it under the series' name, already in the reader's units. */
export interface CardReading {
  readonly label: string;
  readonly value: string;
  /** Printed at the far end of the row: the date of a reading labelled by its year. */
  readonly note?: string;
  /** The average a day of a yearly amount, for a series with `perDay`. */
  readonly perDay?: string;
  /** The whole year's amount, for a series with `meta.perMonth`, whose reading is a month's. */
  readonly perYear?: string;
}

/** What the detail card prints: a bar or an event, or a series, which has no span of its own. */
export type CardContent = Omit<BarContent, 'from' | 'to'> &
  Partial<Pick<BarContent, 'from' | 'to'>> & {
    readonly reading?: CardReading;
    /** The name of the series' description in `public/data/metrics`. */
    readonly metric?: string;
    /** The institution a budget line is about, named in full under the line's name. */
    readonly institution?: string;
    /** What to pick on Eurostat's page to see the series. */
    readonly eurostat?: EurostatGuide;
  };

/** One line of directions for Eurostat's page: a dimension, as named there, and what to pick in it. */
export interface EurostatRow {
  readonly dimension: string;
  readonly option: string;
  readonly code?: string;
  /** The option in Bulgarian, since Eurostat's page is in English. */
  readonly meaning?: string;
}

/** How to reach a series on Eurostat, whose link opens the dataset's default view. */
export interface EurostatGuide {
  readonly dataset: string;
  readonly url: string;
  /** The link is a saved view that already has these options set. */
  readonly preset: boolean;
  readonly rows: readonly EurostatRow[];
}

/** One data item of the gantt series. */
export interface GanttBar {
  readonly content: BarContent;
  readonly name: string;
  /** Read by slot in `renderBar`: lane, from, to, label, ongoing, term, selection, edge, badge. */
  readonly value: (number | string)[];
  readonly itemStyle: { readonly color: string };
}

/** A term of the office itself, whoever holds it. A `null` end has no fixed date. */
export interface GanttTerm {
  readonly value: [string, string | null];
  readonly comment?: string;
  readonly sources?: readonly Source[];
}

/** One row of the chart, split into as many lanes as its bars overlap. */
export interface GanttGroup {
  readonly name: string;
  readonly description?: string;
  readonly items: GanttItem[];
  readonly mandate?: readonly GanttTerm[];
  /**
   * The `status`es whose bars this row draws in a light shade of the holder's
   * colour, as the budget row draws a carried-over budget: `["служебен"]` sets
   * caretaker cabinets apart from elected ones.
   */
  readonly lightStatuses?: readonly string[];
  /**
   * The `status`es whose bars this row marks with a round badge holding the
   * status' first letter, leaving the bar's colour alone: `["служебен"]` puts
   * a „С“ at the start of a caretaker minister's bar.
   */
  readonly badgeStatuses?: readonly string[];
}

/** One period of an event. A `null` end is an event still running. */
export interface EventItem {
  readonly name: string;
  readonly description?: string;
  /** One day, or a span: a `null` end is still going. */
  readonly value: readonly [string] | readonly [string, string | null];
  readonly sources?: readonly Source[];
}

/** One entry of `public/data/events.json`: its bands and lines across both grids. */
export interface TimelineEvent {
  readonly id: string;
  readonly meta: {
    readonly style: { readonly itemStyle: { readonly color: string } };
    /** `false` drops the name written on its bands and lines; the tooltip still carries it. */
    readonly label?: boolean;
  };
  readonly items: readonly EventItem[];
}

/** Where one figure stands in a budget law, so that a reader can find and check it. */
export interface LawCitation {
  /** The act's exact title. */
  readonly title: string;
  /** The figure as the law prints it. */
  readonly amount: number;
  readonly amountUnit: string;
  /** „единствен“ where the act prints „Член единствен“, its only article, as most decrees do. */
  readonly article: number | 'единствен';
  /** A law's list can have no paragraphs, and then `point` and `letter` place the figure. */
  readonly paragraph?: number;
  readonly point?: number;
  readonly letter?: string;
  /** Set when the figure stands in an annex to the article. */
  readonly annex?: string;
  readonly row: string;
  readonly column: string;
  readonly gazette: {
    readonly citation: string;
    readonly date: string;
    /** The page printed in the gazette, not the page of a PDF; `null` where no copy of the issue shows it. */
    readonly page: number | null;
    /** Where the act starts, given only when `page` is unknown. */
    readonly actPage?: number;
    /** A year can lack either link, never both. */
    readonly actUrl: string | null;
    readonly issueUrl: string | null;
  };
  readonly fileUrl: string;
  /** The page of `fileUrl`. */
  readonly filePage: number;
}

/** Where an institution's figure on the /today page comes from: a chart line, or its own citation. */
type TodayFigure =
  | { readonly series: string }
  /** `value` is in euro. */
  | { readonly value: number; readonly sources: readonly LawCitation[] };

/** An institution on the /today page. */
export type TodayEntry = TodayFigure & {
  readonly name: string;
  readonly abbr?: string;
  /** Short name of the law, set when it is not the state budget act the page's note names. */
  readonly lawShort?: string;
  /** The bodies inside it. Together with any reserve row they add up to its total. */
  readonly parts?: readonly TodayEntry[];
};

/** `public/data/today.json`. */
export interface TodayData {
  readonly year: number;
  readonly entries: readonly TodayEntry[];
}

/** A figure as a ministry's or the statistics institute's file prints it, such as the Ministry of
 *  Finance's monthly fiscal reserve or a table of НСИ's Statistical Yearbook: no gazette stands behind
 *  it, so the file itself and a copy of it are the source. */
export interface ReportCitation {
  /** The file's title on the ministry's page. */
  readonly title: string;
  readonly publisher: string;
  /** The day the figure stands for. */
  readonly date: string;
  /** The figure as the file prints it. */
  readonly amount: number;
  readonly amountUnit: string;
  /** The row's label as printed. */
  readonly row: string;
  /** What the figure covers, where the source has changed that over the years. */
  readonly scope?: string;
  /** For one of a point's several `reports`: whether its amount was added to the value or taken from it. */
  readonly operation?: 'add' | 'subtract';
  readonly fileUrl: string;
  /** The copy kept in `public/`, relative to the site, for when the ministry's link moves. */
  readonly copy: string;
  /** The page of a PDF; a spreadsheet has none. */
  readonly filePage?: number;
}

/** One reading of a statistical series. */
export interface ChartPoint {
  readonly date: string;
  readonly value: number;
  readonly change?: number;
  readonly change_percent?: number;
  /** The reading's own citations, for a series whose figures don't share one table. */
  readonly sources?: readonly LawCitation[];
  /** The ministry file the reading comes from, for a series published one file a period. */
  readonly report?: ReportCitation;
  /** The rows of one table a reading is calculated from, for a figure no source publishes whole,
   *  each marked with its `operation`: the value is their sum. */
  readonly reports?: readonly ReportCitation[];
  /** The source changed what it measures from this reading on, so the line does not join it to the
   *  one before: the step between the two would read as a movement that never happened. */
  readonly breakBefore?: boolean;
  /** The details behind this value: how an amendment changed it, or what is known about a jump. Kept in the data, not displayed. */
  readonly comment?: string;
  /** Where this value comes from, when that isn't the series' own dataset. */
  readonly dataset?: { readonly id: string; readonly period: string };
}

/** A level drawn across the line grid, in the series' own unit. */
export interface HorizontalLine {
  readonly value: number;
  readonly color: string;
  readonly width: number;
  /** Solid when left out. */
  readonly type?: 'solid' | 'dashed' | 'dotted';
  /** Printed on the line at all times. */
  readonly label?: string;
}

/** One entry of `public/data/chart-extras.json`: what a series brings along when it is on. */
export interface ChartExtras {
  readonly chartId: string;
  /** The legend's group the series is listed under, by its Bulgarian heading. */
  readonly group?: string;
  readonly horizontalLines?: readonly HorizontalLine[];
  /** A saved Eurostat view with the series' options set, by dataset code; it replaces that source's link. */
  readonly eurostatLinks?: Readonly<Record<string, string>>;
  /** Shades the area between the line and zero in a light tint of its colour. */
  readonly fill?: boolean;
  /** Adds the average a day, the year's amount over its days, to a yearly money series' readings. */
  readonly perDay?: boolean;
}

/** A dataset behind a series, as `public/data/charts.json` cites it. */
export interface ChartSource {
  readonly name: { readonly en: string; readonly bg: string };
  readonly dataset_id: string;
  readonly url: readonly string[];
}

/** One option a series was extracted with. */
export interface DatasetOption {
  readonly code: string;
  readonly label?: { readonly en: string; readonly bg: string };
}

/** One series of `public/data/charts.json`, as bulfin-bigtime normalises it. */
export interface ChartSeries {
  readonly id: string;
  readonly name: string;
  readonly shortName?: string;
  /** `coefficient` is a published scale such as Gini's 0–100: not a percentage, and drawn on its own axis. */
  readonly unit: 'BGN' | 'EUR' | 'percent' | 'coefficient';
  readonly sources?: readonly ChartSource[];
  /** The dataset and its filters, by dimension; `freq.code` is Eurostat's: `A` annual, `M` monthly. */
  readonly dataset?: {
    readonly id?: string;
    readonly selection?: Readonly<Record<string, DatasetOption>>;
  };
  /**
   * `axis` takes a series off the shared axis, where the scales would flatten one line or the
   * other: a large percentage, or an amount per person a month beside billions.
   * `startsOff` keeps a part of a larger total out of the opening view, which would otherwise crowd it.
   * `wholeYear` marks a figure that stands for a calendar year and is dated on its last day, such as a
   * budget or a year's deficit: its line holds flat across the year, as nothing lies between two years.
   * `planOf` makes the series the planned figures of the series with that id, such as a draft budget's
   * deficit beside Eurostat's: it is drawn in that series' colour and switched with it, and has no
   * legend entry of its own.
   * `perMonth` draws a yearly amount per person, such as Eurostat's average salary, as its average a
   * month, a twelfth, so that it reads beside monthly figures on the monthly axis. The stored value
   * stays the year's, as the source publishes it, and the tooltip and the card state it too.
   */
  readonly meta?: {
    readonly style?: Readonly<Record<string, unknown>>;
    readonly axis?: 'inflation' | 'monthly';
    readonly startsOff?: boolean;
    readonly wholeYear?: boolean;
    readonly planOf?: string;
    readonly perMonth?: boolean;
  };
  readonly data: readonly ChartPoint[];
  /** From `chart-extras.json`, which is kept apart so that regenerating the series leaves it alone. */
  readonly horizontalLines?: readonly HorizontalLine[];
  /** The legend's group, from `chart-extras.json`; a series without one is listed under „Други“. */
  readonly group?: string;
  /** From `chart-extras.json`: the area between the line and zero is shaded. */
  readonly fill?: boolean;
  /** From `chart-extras.json`: each reading also states the average a day of its year. */
  readonly perDay?: boolean;
  /** The series whose `meta.planOf` names this one, hung on it at load. */
  readonly plan?: ChartSeries;
  /** The hypotheses of `hypotheses.json` that name this series, hung on it at load. */
  readonly hypotheses?: readonly HypothesisSeries[];
}

/* `public/data/budget-periods.json` — when each budget law was actually in
   force. Every law applies from 1 January even when parliament passes it in
   July; until then spending runs on the previous year's framework. */

export interface BudgetPeriodLaw {
  readonly title: string;
  readonly dv: string;
  readonly promulgated?: string;
  readonly url?: string;
  readonly note?: string;
  readonly inForceReference?: string | null;
  /** Whether the „влиза в сила“ clause was read in the law itself. */
  readonly inForceFromVerified?: boolean;
  /** `null` where the PDF is a scan without a usable text layer — never guessed. */
  readonly adopted: string | null;
  readonly assembly?: string | null;
}

export interface BudgetPeriodYear {
  readonly year: number;
  readonly law: BudgetPeriodLaw;
  readonly lateByDays: number;
  /** The stretch of the year before its own law: the extension laws behind it. */
  readonly gap?: { readonly laws: readonly BudgetPeriodLaw[] };
  /** What else the year's own bar cites after its law, such as the deficit the law planned and
   *  the amendments that changed it, each with its full citation. */
  readonly sources?: readonly Source[];
}

/** One segment of a gapless, non-overlapping partition of the whole span. */
export interface BudgetRegime {
  readonly from: string;
  readonly to: string;
  readonly budgetYear: number;
  /** `own` — that year's own law; `carryover` — the previous year's, extended. */
  readonly kind: 'own' | 'carryover';
  /** The ДВ citations of the laws that made this segment. */
  readonly laws: readonly string[];
}

export interface BudgetPeriods {
  readonly budgets: readonly BudgetPeriodYear[];
  readonly regimes: readonly BudgetRegime[];
}

/**
 * What a hypothesis says one reading of its line should be. An exact `value` is drawn as a
 * line; `above`/`below` (strict) as a band, since a bound alone gives no single value.
 */
export interface HypothesisPoint {
  /** The reading it is set against, dated as the line's own points are. */
  readonly date: string;
  readonly value?: number;
  readonly above?: number;
  readonly below?: number;
  /** How many days of the reading's period fall within the hypothesis' scope. */
  readonly daysCovered: number;
}

/**
 * The time a hypothesis is about: every term of `name` in the `roles.json` row `role`, from the
 * day `from` on when it is given, or the days from `from` to `to`, both included.
 */
export type HypothesisScope =
  | { readonly role: string; readonly name: string; readonly from?: string }
  | { readonly from: string; readonly to: string };

/** A claim about one line of `public/data/charts.json`, to compare with what the line shows. */
export interface Hypothesis {
  readonly id: string;
  /** The claim in Bulgarian, as a reader would put it. */
  readonly statement: string;
  /** Who made the claim. Its sources may quote others too, such as the one it answers. */
  readonly author?: string;
  readonly chartId: string;
  readonly scope: HypothesisScope;
  /** Where the claim was made, such as a broadcast with the moment it is said. */
  readonly sources?: readonly HypothesisSource[];
  /** The quote retold with what really happened, in the speaker's own frame, for the reader to
   *  set beside it. */
  readonly reality?: string;
  /** What the black line shows, a line of text per year: how the year really ended. */
  readonly description?: readonly string[];
  readonly data: readonly HypothesisPoint[];
  /** Days marked across the chart while the hypothesis is shown, such as where its scope's
   *  budgets begin and end. */
  readonly verticalLines?: readonly HypothesisVerticalLine[];
  /** Budget years shaded across the chart while the hypothesis is shown. */
  readonly budgets?: readonly HypothesisBudget[];
  /** A stretch of the line drawn out in red while the hypothesis is shown, from its first reading
   *  to its last, as a highlight's is. It gives way while one of its notes is lit, so the note's
   *  own stretch is what stands out. */
  readonly segment?: HypothesisSegment;
  /** Its own black line left undrawn, points and all; what it brings along is still drawn. */
  readonly hideLine?: boolean;
  /** Its claimed points drawn alone, with no dashed line joining them. */
  readonly pointsOnly?: boolean;
  /** Notes under the hypothesis, each pointing at the chart when clicked. */
  readonly highlights?: readonly HypothesisHighlight[];
}

/**
 * A note under a hypothesis that points at the chart. Clicked, it lights the bars it names, the
 * rest dimmed and no card opened, and draws out the stretch of the hypothesis' line it names.
 */
export interface HypothesisHighlight {
  /** What the note says under the hypothesis. Without it the note is not listed: only its
   *  `trigger` or `realityTrigger` lights it. */
  readonly text?: string;
  /** The words of a source's quote the note answers, exactly as the quote has them. Clicked in
   *  the quote, they light the note as the note itself does. */
  readonly trigger?: string;
  /** The words of the hypothesis' `reality` the note answers, exactly as it has them, lit and
   *  clicked as the `trigger` is, so the quote and its retelling go in pairs. */
  readonly realityTrigger?: string;
  /** Bars by their row, name and first day, as `roles.json` or the budget row has them. The
   *  first is the one the chart brings into view. */
  readonly bars?: readonly { readonly row: string; readonly name: string; readonly from: string }[];
  /** Two readings of the hypothesis' line, both included, and the readings between them. */
  readonly segment?: HypothesisSegment;
  /** A stretch of the hypothesis' own line, the claim, drawn out as `segment` is on the line it
   *  is read against, so the claim and the reading can be lit together. */
  readonly claim?: HypothesisSegment;
  /** Further stretches drawn as `segment` is, each in its own `color`, up to
   *  `MAX_EXTRA_SEGMENTS`. */
  readonly segments?: readonly HypothesisSegment[];
  /** `false` leaves the hypothesis' own line off while the note is lit, with all it draws on it:
   *  the note is read on its `alsoCharts` alone. */
  readonly ownLine?: boolean;
  /** Where what the note says comes from, linked after it. */
  readonly sources?: readonly Source[];
  /** Where the words of `reality` its `realityTrigger` names come from, each linked as
   *  „[източник]“ before them: a line of the chart by its `charts.json` id, titled by its name
   *  and linked to its first source's first link, whatever the source, or a source of its own. */
  readonly realitySources?: readonly RealitySource[];
  /** Other lines, by `charts.json` id, drawn out over the same segment and switched on with the
   *  note. */
  readonly alsoCharts?: readonly string[];
  /** Lines on which a dashed reference line joins the segment's first and last readings; hovered,
   *  it tells the change between them and the line's `text`. */
  readonly referenceLines?: readonly HypothesisReferenceLine[];
  /** Days marked across the chart while the note is lit, such as where its budget begins and
   *  ends. */
  readonly verticalLines?: readonly HypothesisVerticalLine[];
}

/**
 * A budget year shaded with a hypothesis: the days its law ran in `budget-periods.json`, from
 * the first day of its own law to the last day it ran extended, both included.
 */
/** A line of the chart, by its `charts.json` id, cited by its name and its source's link. */
export interface ChartCitation {
  readonly chartId: string;
}

export type RealitySource = Source | ChartCitation;

/** A source of a hypothesis. Its quote, when it has a `highlight`, is clicked as a note is. */
export interface HypothesisSource extends Source {
  readonly highlight?: Omit<HypothesisHighlight, 'text'>;
}

/** A stretch of a line, by two of its readings' dates. */
export interface HypothesisSegment {
  readonly from: string;
  readonly to: string;
  /** Only the parts of the stretch strictly under this value are drawn out: a stepped year whose
   *  reading is under it, and on a plain line the run down to where it crosses the value. */
  readonly below?: number;
  /** Only the readings are marked, with no line between them. */
  readonly dots?: boolean;
  /** Readings, by date, left unmarked. */
  readonly except?: readonly string[];
  /** The stretch's colour, red when not given. */
  readonly color?: string;
}

export interface HypothesisBudget {
  readonly budgetYear: number;
  readonly from: string;
  readonly to: string;
  readonly label: string;
}

/**
 * A day marked across the chart with a hypothesis. One set by a budget names its `budgetYear`
 * and `edge`: the first day of that year's own law in `budget-periods.json`, or its last.
 */
export interface HypothesisVerticalLine {
  readonly date: string;
  readonly label: string;
  readonly budgetYear?: number;
  readonly edge?: 'start' | 'end';
}

/** A reference line of a highlight: on the `charts.json` line `chartId`, with what it says. */
export interface HypothesisReferenceLine {
  readonly chartId: string;
  /** What the line says. `{from}`, `{to}` and `{change}` (unsigned) are filled with the line's
   *  readings in the reader's unit, so an amount follows the euro/лева toggle. */
  readonly text?: string;
  /** Two readings of the line the dashed line joins, when not the segment's first and last, so
   *  one note can draw several on the same line. */
  readonly from?: string;
  readonly to?: string;
}

/** `public/data/hypotheses.json`. */
export interface HypothesesData {
  readonly title: string;
  readonly description: string;
  readonly hypotheses: readonly Hypothesis[];
}

/**
 * One person in `public/data/persons.json`: the portrait shown beside their name where a
 * hypothesis quotes them. `name` is the join key and matches the `author` of a hypothesis or of
 * its sources exactly; a namesake must never get someone else's face, so nothing is matched
 * loosely.
 */
export interface PersonEntry {
  readonly name: string;
  /** The portrait under `public/persons/`, relative to the base href. */
  readonly photo: string;
  /** The file's own page, Wikimedia Commons for a freely licensed one. */
  readonly photoSource: string;
  /** Who took or published the photo, and its licence: the credit the licence asks for. */
  readonly photoCredit: string;
}

/** One point of a hypothesis set against the line's reading for the same date. */
export interface HypothesisReading {
  readonly point: HypothesisPoint;
  /** The line's value; `null` where it has no reading for that date. */
  readonly actual: number | null;
  /** Whether the line bears the hypothesis out; `null` without a reading. */
  readonly holds: boolean | null;
}

/**
 * A hypothesis as its line draws it: in the line's unit, on its axis, each point the value the
 * line would show were the hypothesis true. `readings` runs alongside `data`.
 */
export interface HypothesisSeries extends ChartSeries {
  readonly hypothesis: Hypothesis;
  readonly readings: readonly HypothesisReading[];
}
