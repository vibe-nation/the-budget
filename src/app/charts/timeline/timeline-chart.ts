import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import * as echarts from 'echarts/core';
import { CustomChart, LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TooltipComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { catchError, forkJoin, of } from 'rxjs';

import { NavSlot } from '../../navigation/nav-slot';
import { PERSONS_URL, portraitOf } from '../../persons/persons';
import { BUDGET_PERIOD_ROW, toBudgetPeriodGroup } from './budget-periods';
import { DetailCard } from './detail-card';
import { EventsMenu } from './events-menu';
import { HypothesesTable } from './hypotheses-table';
import { LegendSearch } from './legend-search';
import { LinesLegend } from './lines-legend';
import {
  RoleOrder,
  applyOrder,
  clearStoredOrder,
  moveRole,
  ordersEqual,
  readStoredOrder,
  readStoredPanelOpen,
  readStoredSelection,
  reconcileOrder,
  restoreSelection,
  storeOrder,
  storePanelOpen,
  storeSelection,
} from './role-order';
import { collectOfficeHolders } from './roles-people';
import { PanelPerson, RoleMove, RoleRow, RolesPanel } from './roles-panel';
import {
  NARROW_WIDTH_PX,
  TimelineOption,
  TimelineView,
  buildTimelineOption,
  ganttWindow,
  gridLeft,
  gridRight,
  legendColumnWidth,
  valueAxisLayout,
} from './timeline-chart-option';
import { PARLIAMENT_GROUP_NAME, attachElections } from './timeline-elections';
import {
  HYPOTHESES_URL,
  HighlightRef,
  ReferencePick,
  attachHypotheses,
  buildHighlightLines,
  buildSourceLines,
  buildHighlightSegments,
  highlightBarIds,
  highlightOf,
  isReferenceSeries,
  litLines,
  ReferencePlace,
  referencePlace,
  referenceNoteOf,
  sameHighlight,
  hypothesesOf,
  hypothesisLegend,
  hypothesisRows,
  readStoredShownHypotheses,
  oneHypothesis,
  storeShownHypotheses,
  switchedHypothesis,
} from './timeline-hypotheses';
import {
  eventSelectionUpdate,
  inMenuOrder,
  readStoredHiddenEvents,
  startingHiddenEvents,
  storeHiddenEvents,
} from './timeline-events';
import { adjustImpreciseOverlaps, buildGanttCategories, laneKey } from './timeline-lanes';
import { StageLayout, stageGrids, stageLayout } from './timeline-stage';
import {
  ValueAxisRanges,
  timeWindow,
  valueAxisPatches,
  valueAxisRanges,
} from './timeline-value-axes';
import { shortDate } from './timeline-format';
import { TimelineZoom } from './timeline-view';
import {
  CHARTS_URL,
  ChartPick,
  DEFAULT_LINE_SHAPE,
  LegendSelection,
  LineShape,
  attachChartExtras,
  attachPlans,
  chartCard,
  chartColor,
  chartOfLine,
  drawnLegend,
  legendOnly,
  legendWith,
  pointAtTime,
  pointMark,
  readStoredLabels,
  startingLegend,
  storeLabels,
  toggledLegend,
} from './timeline-lines';
import {
  CURRENCIES,
  Currency,
  MoneyChoice,
  MoneyView,
  Scale,
  readStoredMoney,
  storeMoney,
} from './timeline-money';
import { largestMagnitude, moneyInView, sameMoney, scaleOptions } from './timeline-scale';
import { Segmented, SegmentedOption } from '../../segmented/segmented';
import {
  GANTT_SERIES_ID,
  RelatedTenureRow,
  centeredZoom,
  paintSelection,
  relatedTenures,
} from './timeline-selection';
import { SNAP_RADIUS_PX, SnapSeries, nearestPoint, snapCandidates } from './timeline-snap';
import {
  hiddenEventsFromUrl,
  hypothesesFromUrl,
  legendFromUrl,
  lineShapeFromUrl,
  moneyFromUrl,
  viewParams,
  viewQuery,
} from './timeline-url';
import {
  BudgetPeriods,
  CardContent,
  ChartExtras,
  ChartPoint,
  ChartSeries,
  Election,
  GanttBar,
  GanttGroup,
  HypothesesData,
  PersonEntry,
  TimelineEvent,
} from './timeline.model';

// `LineChart` hosts the today line and the events: marks on empty series.
echarts.use([
  CustomChart,
  LineChart,
  GridComponent,
  DataZoomComponent,
  LegendComponent,
  TooltipComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  LabelLayout,
  CanvasRenderer,
]);

const ROLES_URL = 'data/roles.json';
const BUDGET_PERIODS_URL = 'data/budget-periods.json';
const CHART_EXTRAS_URL = 'data/chart-extras.json';
const ELECTIONS_URL = 'data/elections.json';
const EVENTS_URL = 'data/events.json';
const AXIS_LABEL_HOVER = '#0b5fff';
/* How long a wheel burst may run before the value axes catch up with the view. */
const VALUE_AXES_SETTLE_MS = 120;

/* The row order before the reader rearranges anything, and what the panel's
   reset restores. A row missing from this list goes to the end. */
const DEFAULT_ROW_ORDER: RoleOrder = [
  'Президент',
  'Вицепрезидент',
  'Народно събрание',
  'Министър-председател',
  'Председател на Народното събрание',
  'Министър на финансите',
  'Председател на комисия по бюджет и финанси',
  BUDGET_PERIOD_ROW,
  'Председател на Сметната палата',
  'Председател на КФН',
  'Директор на Българска Банка за Развитие',
  'Заместник-министри на финансите',
];

/* The rows a first visit shows. The rest are in the panel, switched off. The
   deputy finance ministers stay off: several lanes at once would crowd the opening view. */
const DEFAULT_SELECTED_ROWS: readonly string[] = DEFAULT_ROW_ORDER.slice(0, 8);

@Component({
  selector: 'app-timeline-chart',
  imports: [
    NgxEchartsDirective,
    RolesPanel,
    DetailCard,
    EventsMenu,
    HypothesesTable,
    LegendSearch,
    LinesLegend,
    Segmented,
  ],
  providers: [provideEchartsCore({ echarts })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline-chart.html',
  styleUrl: './timeline-chart.css',
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class TimelineChart {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly navSlot = inject(NavSlot);
  private readonly location = inject(Location);
  /* The address as the page was opened: what a shared link asks for wins over what this browser has stored. */
  private readonly openedWith = viewParams(this.location.path());
  private readonly toolbar = viewChild.required('toolbar', { read: TemplateRef });

  private readonly groups = signal<readonly GanttGroup[] | null>(null);
  protected readonly charts = signal<readonly ChartSeries[]>([]);
  /* Which series the reader has on. The HTML legend reads it; the chart draws it
     (`drawnLegend`), and its legend component is never drawn. */
  protected readonly legendSelection = signal<LegendSelection>({});
  protected readonly legendColumnPx = computed(() => legendColumnWidth(this.charts()));
  /* The detail panel covers the chart's right from the grid's edge: the legend and its gap. */
  protected readonly detailPanelPx = computed(() => gridRight(this.charts(), false));
  /* Measured text, so worked out once per set of series and units, not on every zoom. */
  private readonly axisLayout = computed(() => valueAxisLayout(this.charts(), this.money()));
  /* The search's text, which narrows the legend's rows; the lines stay as they are. */
  protected readonly legendQuery = signal('');
  private readonly events = signal<readonly TimelineEvent[]>([]);
  private readonly storedHiddenEvents = readStoredHiddenEvents();
  private readonly hiddenEvents = signal<ReadonlySet<string>>(this.storedHiddenEvents ?? new Set());
  protected readonly eventToggles = computed(() =>
    inMenuOrder(this.events()).map(({ id, items, meta }) => ({
      id,
      label: items[0].name,
      color: meta.style.itemStyle.color,
      shown: !this.hiddenEvents().has(id),
    })),
  );
  /* Which hypotheses are on. Off until asked for: a hypothesis is not data. */
  private readonly shownHypotheses = signal(readStoredShownHypotheses());
  /* The hypotheses, in a table above the chart whose rows switch them. */
  /* The portraits of who the hypotheses quote. */
  private readonly persons = signal<readonly PersonEntry[]>([]);
  protected readonly hypothesisTableRows = computed(() =>
    hypothesisRows(this.charts(), this.shownHypotheses(), this.persons()),
  );
  private readonly names = computed(() => (this.groups() ?? []).map((group) => group.name));
  protected readonly error = signal<string | null>(null);

  protected readonly order = signal<RoleOrder>([]);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly panelOpen = signal(false);
  protected readonly focusedRole = signal<string | null>(null);

  /* The bar picked on the chart, and whether its card is showing: the card's ✕
     shuts the card and leaves the bar lit. */
  protected readonly selectedBar = signal<GanttBar | null>(null);
  /* A clicked event or line shares the card with the bars, one at a time. */
  protected readonly selectedEntry = signal<CardContent | null>(null);
  protected readonly selectedPick = signal<ChartPick | null>(null);
  protected readonly card = computed<CardContent | null>(() => {
    const pick = this.selectedPick();
    return pick
      ? chartCard(pick.chart, pick.point, this.money())
      : (this.selectedEntry() ?? this.selectedBar()?.content ?? null);
  });
  protected readonly cardOpen = signal(false);
  /* The sources of the card showing, which may mark their days on the chart. */
  private readonly cardSources = computed(
    () => (this.cardOpen() ? (this.card()?.sources ?? []) : []),
    {
      equal: (a, b) => a.length === b.length && a.every((source, i) => source === b[i]),
    },
  );
  /* The note under a hypothesis last clicked: its bar is selected and its stretch drawn out. */
  protected readonly activeHighlight = signal<HighlightRef | null>(null);
  /* The dashed reference line last clicked under the lit note: its popover stays over the chart
     until closed, or until the note goes out. */
  private readonly referencePick = signal<ReferencePick | null>(null);
  protected readonly referenceNote = computed(() =>
    referenceNoteOf(
      highlightOf(this.charts(), this.activeHighlight()),
      this.referencePick(),
      this.money(),
    ),
  );
  /* Where the popover stands, in the chart's pixels; null while its line is out of the zoom. */
  protected readonly referenceAt = signal<ReferencePlace | null>(null);
  protected readonly shortDate = shortDate;
  protected readonly related = signal<readonly RelatedTenureRow[]>([]);

  protected readonly currencies = CURRENCIES;
  /* One option: lit while the numbers show, a click switches them. */
  protected readonly labelOptions: readonly SegmentedOption<boolean>[] = [
    { value: true, label: 'Покажи числата' },
  ];
  /* What the reader picked; `money` is what the chart draws in, which `auto`, or a lone line too
     small for the magnitude picked, works out from the lines on. */
  private readonly moneyChoice = signal<MoneyChoice>(
    moneyFromUrl(this.openedWith, readStoredMoney()),
  );
  protected readonly money = computed<MoneyView>(
    () => moneyInView(this.moneyChoice(), this.charts(), this.legendSelection()),
    { equal: sameMoney },
  );
  /* A lone small line greys out the magnitudes it would read „0“ in. */
  protected readonly scales = computed(() =>
    scaleOptions(
      largestMagnitude(this.moneyChoice().currency, this.charts(), this.legendSelection()),
    ),
  );
  /* The toolbar lights `auto` while it is chosen, and otherwise the magnitude drawn in, which a
     lone small line may have stepped down to. */
  protected readonly scaleShown = computed<Scale>(() =>
    this.moneyChoice().magnitude === 'auto' ? 'auto' : this.money().magnitude,
  );
  protected readonly labels = signal(readStoredLabels());
  protected readonly lineShape = signal<LineShape>(
    /* The Настройки button is hidden, so a shape stored before it went would hold with no way
       to change it: only a link's `shape` overrides the default. */
    lineShapeFromUrl(this.openedWith, DEFAULT_LINE_SHAPE),
  );

  protected readonly narrow = signal(
    typeof window !== 'undefined' && window.innerWidth < NARROW_WIDTH_PX,
  );

  private readonly orderedGroups = computed(() => applyOrder(this.groups() ?? [], this.order()));
  private readonly visibleGroups = computed(() =>
    this.orderedGroups().filter((group) => this.selected().has(group.name)),
  );

  private readonly viewportHeight = signal(typeof window !== 'undefined' ? window.innerHeight : 0);
  /* The chart's height follows the lanes of the rows shown, so a row switched on
     never squeezes the others; equal layouts are one, so a window resize that
     leaves the lanes at their bound changes nothing. */
  /* The zoom as it stood when the wheel last came to rest; `null` for the opening view.
     The rows drop the lanes with no bar in it, so a burst of the wheel changes them once. */
  private readonly zoomSettled = signal<TimelineZoom | null>(null);
  private readonly lanesWindow = computed(() =>
    ganttWindow(this.groups() ?? [], this.zoomSettled() ?? undefined),
  );
  /* Equal for equal lanes, so a zoom that keeps the lanes as they are rebuilds nothing. */
  private readonly lanes = computed(() => laneKey(this.visibleGroups(), this.lanesWindow()));
  protected readonly stage = computed<StageLayout>(
    () =>
      stageLayout(
        buildGanttCategories(this.visibleGroups(), this.lanesWindow()).labels.length,
        this.viewportHeight(),
      ),
    {
      equal: (a, b) =>
        a.height === b.height && a.ganttHeight === b.ganttHeight && a.linesTop === b.linesTop,
    },
  );

  protected readonly rows = computed<readonly RoleRow[]>(() =>
    this.orderedGroups().map((group) => ({
      name: group.name,
      description: group.description ?? group.name,
    })),
  );
  /* Everyone the rows panel's search can find: the people of every row, shown or not. Народно
     събрание's bars are assemblies and the budget row's are laws, so neither holds people. */
  protected readonly panelPeople = computed<readonly PanelPerson[]>(() => {
    const persons = this.persons();
    const skip = new Set([PARLIAMENT_GROUP_NAME, BUDGET_PERIOD_ROW]);
    return collectOfficeHolders(this.groups() ?? [], skip).map((holder) => ({
      ...holder,
      portrait: portraitOf(holder.name, persons),
    }));
  });
  /* The office-holders picked in the rows panel, in the order picked: their bars are lit. */
  protected readonly pickedPersons = signal<readonly string[]>([]);
  protected readonly isDefaultOrder = computed(() =>
    ordersEqual(this.order(), this.defaultOrder()),
  );
  private readonly defaultOrder = computed(() => reconcileOrder(this.names(), DEFAULT_ROW_ORDER));

  protected readonly initOpts = { renderer: 'canvas' as const };

  /* The `[options]` binding creates the chart, so it gets the config only until
     the instance exists. After that the instance is updated directly: publishing
     through the binding would drop the reader's zoom. */
  protected readonly initialOption = signal<TimelineOption | null>(null);
  private chart: echarts.EChartsType | null = null;
  private hoveredLabel: { el: any; fill: string } | null = null;
  /* The bars as last built, with their selection painted in. A selection updates
     these alone; only a change of rows or layout rebuilds the chart. */
  private bars: GanttBar[] = [];
  /* Bars picked together with ctrl-click: lit without a card. */
  private picked: readonly string[] = [];
  private axis = { min: 0, max: 1 };
  /* What the value axes depend on from the chart itself, kept here because reading
     it back with `getOption` costs too much on every wheel tick. */
  private zoomShown: TimelineZoom | undefined;
  private legendShown: LegendSelection | undefined;
  private rangesDrawn = '';
  /* The left edge both grids are drawn at: it follows the value axes switched on. */
  private leftDrawn = 0;
  /* The points the pointer can take, with each series' index in the option. */
  private snapSeries: readonly SnapSeries[] = [];
  private axesTimer: ReturnType<typeof setTimeout> | null = null;
  /* The series carrying the point mark, which the next pick has to clear. */
  private markedChart: ChartSeries | null = null;
  /* The card id of the event drawn as selected, which the next pick has to clear. */
  private litEvent: string | null = null;

  constructor() {
    effect((onCleanup) => {
      this.navSlot.content.set(this.toolbar());
      onCleanup(() => this.navSlot.content.set(null));
    });

    if (typeof window !== 'undefined') {
      const onResize = () => this.viewportHeight.set(window.innerHeight);
      window.addEventListener('resize', onResize, { passive: true });
      this.destroyRef.onDestroy(() => window.removeEventListener('resize', onResize));
    }

    /* The canvas takes its new height before the grids are placed in it, and the
       grids move by an update: a rebuild would drop the reader's zoom. */
    effect(() => {
      const stage = this.stage();
      untracked(() => {
        const chart = this.chart;
        if (!chart) return;
        chart.getDom().style.height = `${stage.height}px`;
        chart.resize();
        chart.setOption({ grid: stageGrids(stage) });
      });
    });

    forkJoin({
      roles: this.http.get<GanttGroup[]>(ROLES_URL),
      periods: this.http.get<BudgetPeriods>(BUDGET_PERIODS_URL),
      charts: this.http.get<ChartSeries[]>(CHARTS_URL),
      chartExtras: this.http.get<ChartExtras[]>(CHART_EXTRAS_URL),
      elections: this.http.get<Election[]>(ELECTIONS_URL),
      events: this.http.get<TimelineEvent[]>(EVENTS_URL),
      hypotheses: this.http.get<HypothesesData>(HYPOTHESES_URL),
      /* A face is only a help to the reader: without them the names still stand. */
      persons: this.http.get<PersonEntry[]>(PERSONS_URL).pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ roles, periods, charts, chartExtras, elections, events, hypotheses, persons }) => {
        /* Before the budget row joins: its dates are the acts' own and must not
           be nudged by the resolver. */
        adjustImpreciseOverlaps(roles);
        attachElections(roles, elections);
        this.charts.set(
          attachHypotheses(
            attachPlans(attachChartExtras(charts, chartExtras)),
            hypotheses.hypotheses,
          ),
        );
        this.events.set(events);
        this.persons.set(persons);
        this.hiddenEvents.set(
          hiddenEventsFromUrl(
            this.openedWith,
            events,
            this.storedHiddenEvents ?? startingHiddenEvents(events),
          ),
        );
        /* In the table's order, so of several named the top row is kept. */
        const hypothesisIds = hypothesisRows(this.charts(), new Set()).map(({ id }) => id);
        this.shownHypotheses.set(
          oneHypothesis(
            hypothesesFromUrl(this.openedWith, hypothesisIds, this.shownHypotheses()),
            hypothesisIds,
          ),
        );
        this.initRows([toBudgetPeriodGroup(periods), ...roles]);
      },
      error: (err) =>
        this.error.set(`Данните не можаха да се заредят (${err?.status ?? 'мрежова грешка'}).`),
    });

    effect(() => {
      const all = this.groups();
      if (!all) return;
      const visible = this.visibleGroups();
      const narrow = this.narrow();
      const money = this.money();
      const labels = this.labels();
      const lineShape = this.lineShape();
      this.lanes();
      untracked(() => this.rebuild(visible, all, narrow, money, labels, lineShape));
    });

    /* The open card's sources marked on the chart, without a rebuild that would reset the zoom. */
    effect(() => {
      const sources = this.cardSources();
      untracked(() => this.chart?.setOption({ series: buildSourceLines(sources) }));
    });

    /* Straight to the address and not through the router: a navigation would scroll
       the page to the top on every switch, and each would be a step of the back button. */
    effect(() => {
      if (!this.groups()) return;
      const factcheck = hypothesesOf(this.charts())
        .map(({ id }) => id)
        .filter((id) => this.shownHypotheses().has(id));
      const query = viewQuery(
        this.charts(),
        this.legendSelection(),
        this.events(),
        this.hiddenEvents(),
        this.moneyChoice(),
        this.lineShape(),
        factcheck,
      );
      this.location.replaceState('/', query, this.location.getState());
    });
  }

  private rebuild(
    visible: readonly GanttGroup[],
    all: readonly GanttGroup[],
    narrow: boolean,
    money: MoneyView,
    labels: boolean,
    lineShape: LineShape,
  ): void {
    const view = this.currentView();
    const legend = view.legend ?? {};
    this.zoomShown = view.zoom;
    this.legendSelection.set(legend);
    this.legendShown = this.drawn(legend);
    const option = buildTimelineOption(visible, all, this.charts(), this.events(), {
      ...view,
      legend: this.legendShown,
      narrow,
      money,
      labels,
      lineShape,
      hiddenEvents: this.hiddenEvents(),
      pick: this.selectedPick(),
      selectedEvent: this.selectedEntry()?.id ?? null,
      highlight: highlightOf(this.charts(), this.activeHighlight()),
      reference: this.referencePick(),
      sources: this.cardSources(),
      persons: this.persons(),
      stage: this.stage(),
      lanesZoom: this.zoomSettled(),
    });
    const gantt = option.series.at(-1) as unknown as { data: GanttBar[] };

    /* A change of rows moves every index, so the selection is found again by id.
       A bar whose row was just hidden takes its card with it. */
    const id = this.selectedBar()?.content.id ?? null;
    const kept = id !== null && gantt.data.some((bar) => bar.content.id === id);
    if (id !== null && !kept) this.clearSelectionState();
    this.picked = this.picked.filter((pick) => gantt.data.some((bar) => bar.content.id === pick));
    /* A row switched on for a picked person brings their bars in it along. */
    if (this.pickedPersons().length)
      this.picked = [...new Set([...this.picked, ...this.personBarIds(gantt.data)])];
    this.litEvent = this.selectedEntry()?.id ?? null;
    gantt.data = paintSelection(gantt.data, kept ? id : this.picked, this.highlightBars());
    this.bars = gantt.data;
    this.axis = { min: +new Date(option.xAxis[0].min), max: +new Date(option.xAxis[0].max) };
    this.rangesDrawn = JSON.stringify(this.valueRanges());
    this.leftDrawn = option.grid[0].left;
    this.snapSeries = snapCandidates(
      option.series,
      [...this.charts(), ...hypothesesOf(this.charts())].map((chart) => chart.id),
    );
    if (kept) this.showBar(id);

    if (!this.chart) {
      this.initialOption.set(option);
      return;
    }
    this.hoveredLabel = null; // its text element does not survive notMerge
    this.chart.setOption(option, { notMerge: true });
  }

  private valueRanges(): ValueAxisRanges {
    return valueAxisRanges(
      this.charts(),
      this.money(),
      this.legendShown,
      timeWindow(this.zoomShown, this.axis),
      this.lineShape(),
    );
  }

  /* The zoom has already rendered the chart by the time this runs, so moving the
     axes here would render it a second time on the same wheel tick. The axes
     follow once per `VALUE_AXES_SETTLE_MS` instead, and after the last tick. */
  protected onDataZoom(event: {
    start?: number;
    end?: number;
    batch?: readonly TimelineZoom[];
  }): void {
    const { start, end } = event.batch?.[0] ?? event;
    if (start === undefined || end === undefined) return;
    this.zoomShown = { start, end };
    if (this.axesTimer !== null) return;
    this.axesTimer = setTimeout(() => {
      this.axesTimer = null;
      this.alignValueAxes();
      this.zoomSettled.set(this.zoomShown ?? null);
    }, VALUE_AXES_SETTLE_MS);
  }

  protected toggleSeries(id: string): void {
    this.applyLegend(toggledLegend(this.legendSelection(), id));
  }

  /* Every line off, whatever the search lists. */
  protected clearSeries(): void {
    this.applyLegend(legendWith(this.legendSelection(), this.charts(), false));
  }

  /* The hypotheses ride along in the legend the chart draws, each by its row in the FactCheck table. */
  private drawn(selection: LegendSelection): LegendSelection {
    const lines = drawnLegend(selection, this.charts());
    /* Each off with its line too: the points it claims mean nothing without the line. */
    return { ...lines, ...hypothesisLegend(this.charts(), this.shownHypotheses(), lines) };
  }

  /* The HTML legend owns which series are on, and sets the chart's legend
     component to match in one update, with the value axes the switch moves: a
     legend action per series would be a full render each, and the axes another. */
  private applyLegend(next: LegendSelection): void {
    /* A row is under the pointer, so its series is lit. Cleared first: a series
       switched off while lit would leave the others faded for it, and come back
       lit when switched on again. */
    this.chart?.dispatchAction({ type: 'downplay' });
    const money = this.money();
    this.legendSelection.set(next);
    this.legendShown = this.drawn(next);
    /* Lines on that move the magnitude leave the axes to the rebuild that follows, which draws
       all in it; ranged here, in the magnitude still drawn, they would be wrong for a moment. */
    const yAxis = this.money() === money ? this.valueAxisUpdate() : null;
    const grid = this.gridUpdate();
    this.chart?.setOption({
      legend: { selected: this.legendShown },
      ...(yAxis ? { yAxis } : {}),
      ...(grid ? { grid } : {}),
    });
  }

  /* A row under the pointer lights its line as hovering the line itself would:
     the series' emphasis fades the others. */
  protected hoverSeries(id: string | null): void {
    if (id) this.chart?.dispatchAction({ type: 'highlight', seriesName: id });
    else this.chart?.dispatchAction({ type: 'downplay' });
  }

  /* Most zoom steps leave the ranges as they were, and an update of the chart is a
     full render, so it is sent only when one has moved. */
  private alignValueAxes(): void {
    const yAxis = this.valueAxisUpdate();
    if (yAxis) this.chart?.setOption({ yAxis });
  }

  /** The value axes as the view now needs them, or `null` while they stand as drawn. */
  private valueAxisUpdate(): object[] | null {
    const ranges = this.valueRanges();
    const drawn = JSON.stringify(ranges);
    if (drawn === this.rangesDrawn) return null;
    this.rangesDrawn = drawn;
    const { percent, money, coefficient, inflation, monthly } = valueAxisPatches(
      ranges,
      this.axisLayout(),
    );
    return [{}, percent, money, coefficient, inflation, monthly];
  }

  /** Both grids' left edge for the lines now on, or `null` while it stands as drawn. */
  private gridUpdate(): object[] | null {
    const { labels } = buildGanttCategories(this.visibleGroups());
    const left = gridLeft(
      labels,
      this.charts(),
      this.legendShown,
      this.axisLayout(),
      this.narrow(),
    );
    if (left === this.leftDrawn) return null;
    this.leftDrawn = left;
    return [{ left }, { left }];
  }

  private initRows(groups: readonly GanttGroup[]): void {
    const ordered = applyOrder(
      groups,
      reconcileOrder(
        groups.map((group) => group.name),
        DEFAULT_ROW_ORDER,
      ),
    );
    const names = ordered.map((group) => group.name);
    const selected = restoreSelection(names, readStoredSelection(), DEFAULT_SELECTED_ROWS);

    this.order.set(reconcileOrder(names, readStoredOrder()));
    this.selected.set(selected);
    this.groups.set(ordered);
    /* With nothing selected the row labels are gone, so the panel has to be
       showing for the rows to stay reachable. */
    this.panelOpen.set(selected.size === 0 || readStoredPanelOpen());
  }

  /* A rebuild replaces the whole option, so what the reader set on the chart
     itself has to be read back and carried over: the zoom. The legend is the
     reader's own as this component holds it, since the chart's carries the
     hypotheses' entries too. */
  private currentView(): TimelineView {
    const option = this.chart?.getOption() as { dataZoom?: TimelineZoom[] } | undefined;
    const zoom = option?.dataZoom?.[0];
    return {
      zoom: zoom ? { start: zoom.start, end: zoom.end } : undefined,
      legend: this.chart
        ? this.legendSelection()
        : legendFromUrl(this.openedWith, this.charts(), startingLegend(this.charts())),
    };
  }

  protected onChartInit(chart: echarts.EChartsType): void {
    this.chart = chart;
    const isRowLabel = (params: any) =>
      params?.componentType === 'yAxis' && params.targetType === 'axisLabel';

    chart.on('mouseover', (params: any) => {
      if (isRowLabel(params)) this.setLabelHover(params.event?.target);
    });
    chart.on('mouseout', (params: any) => {
      if (isRowLabel(params)) this.clearLabelHover();
    });
    chart.getZr().on('globalout', () => this.clearLabelHover());
    /* ECharts adds its own move handler on its first render, after this one, and
       it would put the pointer back under the cursor; a microtask runs once every
       handler of the move is done, so the re-aim at a point within reach stands. */
    chart
      .getZr()
      .on('mousemove', ({ offsetX, offsetY }: { offsetX: number; offsetY: number }) =>
        queueMicrotask(() => this.snapPointer(offsetX, offsetY)),
      );
    /* A click on nothing at all is how a reader lets go of the selection. */
    chart.getZr().on('click', (event: any) => {
      if (!event.target && (this.card() || this.picked.length)) this.clearSelection();
    });
    /* After every render, zoom and resize included, the popover follows its line. */
    chart.on('finished', () => this.placeReference());

    /* The side panels push the page, so the chart's own width decides the layout
       rather than the window's. */
    const observer = new ResizeObserver(([entry]) =>
      this.narrow.set(entry.contentRect.width < NARROW_WIDTH_PX),
    );
    observer.observe(chart.getDom());
    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      if (this.axesTimer !== null) clearTimeout(this.axesTimer);
    });
  }

  /* Axis labels have no emphasis state in ECharts, so hover recolours the zrender
     text element itself. */
  private setLabelHover(el: any): void {
    if (!el?.setStyle || this.hoveredLabel?.el === el) return;
    this.clearLabelHover();
    this.hoveredLabel = { el, fill: el.style?.fill };
    el.setStyle({ fill: AXIS_LABEL_HOVER });
  }

  private clearLabelHover(): void {
    const hovered = this.hoveredLabel;
    if (!hovered) return;
    this.hoveredLabel = null;
    if (hovered.el.__zr) hovered.el.setStyle({ fill: hovered.fill });
  }

  protected onChartClick(event: any): void {
    /* A click on a row label opens the panel at that row. */
    if (
      event.componentType === 'yAxis' &&
      event.targetType === 'axisLabel' &&
      typeof event.value === 'string'
    ) {
      this.setPanelOpen(true);
      this.focusedRole.set(event.value.replace('\0', ''));
      return;
    }

    if (
      (event.componentType === 'markArea' || event.componentType === 'markLine') &&
      event.data?.content
    ) {
      this.toggleEntry(event.data.content);
      return;
    }

    /* A dashed reference line of the lit note opens its popover, not the line's card. */
    if (
      event.componentType === 'markLine' &&
      isReferenceSeries(event.seriesId) &&
      typeof event.data?.refIndex === 'number'
    ) {
      this.toggleReference(event.seriesId, event.data.refIndex);
      return;
    }

    /* A line, one of its points, or a level it draws across the grid. */
    const chart = chartOfLine(this.charts(), event.seriesName, event.seriesId);
    if (chart) {
      this.togglePick({ chart, point: this.clickedPoint(chart, event) });
      return;
    }

    if (event.seriesId !== GANTT_SERIES_ID || !event.data?.content) return;
    const id: string = event.data.content.id;
    /* Ctrl-click (⌘ on a Mac) adds the bar to those lit, or takes it out, and opens no card. */
    const native = event.event?.event;
    if (native?.ctrlKey || native?.metaKey) {
      this.togglePicked(id);
      return;
    }
    /* A second click on the open bar lets it go; on a bar whose card was closed,
       it brings the card back. */
    if (this.selectedBar()?.content.id === id && this.cardOpen()) this.clearSelection();
    else this.selectBar(id);
  }

  /* Over the lines only: the bars keep a free pointer, and follow through the link. */
  private snapPointer(x: number, y: number): void {
    const chart = this.chart;
    if (!chart || !chart.containPixel({ gridIndex: 1 }, [x, y])) return;
    const timeAt = (px: number) =>
      chart.convertFromPixel({ xAxisIndex: 1 }, px) as unknown as number;
    const found = nearestPoint(
      this.snapSeries,
      (id) => this.legendShown?.[id] !== false,
      [x, y],
      [timeAt(x - SNAP_RADIUS_PX), timeAt(x + SNAP_RADIUS_PX)],
      (seriesIndex, value) =>
        chart.convertToPixel({ seriesIndex }, value as [string, number]) as unknown as [
          number,
          number,
        ],
    );
    if (!found) return;
    /* A pointer update ends by hiding the tooltip, as this axis raises none of its
       own. ECharts' own move handler lets the tooltip of the point under the cursor
       cancel that hide through this very hook; here it comes after that point's
       tooltip has shown, so the hide is dropped instead. */
    const dispatchAction = (payload: { type: string }) => {
      if (payload.type !== 'hideTip') chart.dispatchAction(payload);
    };
    chart.dispatchAction({
      type: 'updateAxisPointer',
      seriesIndex: found.seriesIndex,
      dataIndex: found.dataIndex,
      dispatchAction,
    });
  }

  /* A point reports its item, whose date finds it: an index would count a line's
     drawn opening. The line reports only that it was hit, so the click's place
     stands in. A level has no point to report. */
  private clickedPoint(chart: ChartSeries, event: any): ChartPoint | null {
    if (event.componentType !== 'series') return null;
    if (event.dataIndex !== undefined)
      return chart.data.find(({ date }) => date === event.data.content.date) ?? null;
    const pixel = [event.event.offsetX, event.event.offsetY];
    const [time] = this.chart?.convertFromPixel({ seriesId: chart.id }, pixel) as unknown as [
      number,
      number,
    ];
    return pointAtTime(chart, time, this.lineShape());
  }

  protected toggleLabels(): void {
    this.labels.update((shown) => !shown);
    storeLabels(this.labels());
  }

  protected setCurrency(currency: Currency): void {
    this.setMoney({ ...this.moneyChoice(), currency });
  }

  protected setMagnitude(magnitude: Scale): void {
    this.setMoney({ ...this.moneyChoice(), magnitude });
  }

  private setMoney(next: MoneyChoice): void {
    const { currency, magnitude } = this.moneyChoice();
    if (next.currency === currency && next.magnitude === magnitude) return;
    this.moneyChoice.set(next);
    storeMoney(next);
  }

  /* The legend switches a series by name, so this needs no rebuild and the zoom
     stays where the reader left it. */
  protected toggleEventBand(id: string): void {
    const hidden = new Set(this.hiddenEvents());
    const shown = hidden.delete(id);
    if (!shown) hidden.add(id);
    this.hiddenEvents.set(hidden);
    storeHiddenEvents(hidden);
    this.chart?.dispatchAction({ type: shown ? 'legendSelect' : 'legendUnSelect', name: id });
  }

  /* Through the legend, as a series switch is, since a hypothesis can widen its axis. One
     switched on shows its line alone, since it is read against that line, and switches off
     the hypothesis shown before: one is shown at a time. Switched off, the lines stay. */
  protected toggleHypothesis(id: string): void {
    const shown = switchedHypothesis(this.shownHypotheses(), id);
    const on = shown.has(id);
    this.shownHypotheses.set(shown);
    storeShownHypotheses(shown);
    const line = this.charts().find(({ hypotheses }) =>
      hypotheses?.some((entry) => entry.id === id),
    );
    this.applyLegend(on && line ? legendOnly(this.charts(), [line]) : this.legendSelection());
    /* A hypothesis switched off takes its lit note along: its bars, stretch and days. */
    const lit = this.activeHighlight()?.hypothesis;
    if (lit !== undefined && !shown.has(lit)) this.clearSelection();
  }

  private toggleEntry(content: CardContent): void {
    const open = this.selectedEntry()?.id === content.id && this.cardOpen();
    this.clearSelectionState();
    if (open) {
      this.paintSelected(null, null);
      return;
    }
    this.selectedEntry.set(content);
    this.cardOpen.set(true);
    this.paintSelected(null, null, content.id);
  }

  private togglePick(pick: ChartPick): void {
    const open = this.card()?.id === chartCard(pick.chart, pick.point).id && this.cardOpen();
    this.clearSelectionState();
    if (open) {
      this.paintSelected(null, null);
      return;
    }
    this.selectedPick.set(pick);
    this.cardOpen.set(true);
    this.paintSelected(null, pick);
  }

  /* A second click on the same note lets it go. Only the lines it draws on stay on, and its bars
     are lit, without a card, those whose rows are shown. */
  protected toggleHighlight(ref: HighlightRef): void {
    const active = this.activeHighlight();
    if (sameHighlight(active, ref) && !active?.reality === !ref.reality) {
      this.clearSelection();
      return;
    }
    const found = highlightOf(this.charts(), ref);
    if (!found) return;
    this.applyLegend(legendOnly(this.charts(), litLines(found)));
    const [barId] = highlightBarIds(found.highlight).filter((id) =>
      this.bars.some((bar) => bar.content.id === id),
    );
    if (barId) {
      this.selectBar(barId, ref);
    } else {
      this.clearSelectionState();
      this.setActiveHighlight(ref);
      this.paintSelected(null, null);
    }
  }

  /* A bar lit by an ordinary click starts the set, its card shut. */
  private togglePicked(id: string): void {
    const lit = this.selectedBar()?.content.id;
    const base = this.picked.length ? this.picked : lit ? [lit] : [];
    const next = base.includes(id) ? base.filter((pick) => pick !== id) : [...base, id];
    this.clearSelectionState();
    this.picked = next;
    this.paintSelected(null, null);
  }

  /* The bars the active highlight names, lit with the one selected. */
  private highlightBars(): string[] {
    const lit = highlightOf(this.charts(), this.activeHighlight());
    return lit ? highlightBarIds(lit.highlight) : [];
  }

  /* The bars of the people picked in the rows panel, among `bars`. */
  private personBarIds(bars: readonly GanttBar[]): string[] {
    const names = new Set(this.pickedPersons());
    return bars.filter((bar) => names.has(bar.content.name)).map((bar) => bar.content.id);
  }

  /* A person picked in the rows panel, or let go. A pick lights all their bars, as ctrl-click
     lights several, and switches on the rows they sat in that are off, or there is nothing to light. */
  protected togglePerson(name: string): void {
    const current = this.pickedPersons();
    const next = current.includes(name)
      ? current.filter((pick) => pick !== name)
      : [...current, name];
    this.clearSelectionState();
    this.pickedPersons.set(next);
    if (next.includes(name)) this.showRowsOf(name);
    this.picked = this.personBarIds(this.bars);
    this.paintSelected(null, null);
  }

  /* A pick's token pressed: their latest bar opens, as a click on it would. */
  protected openPerson(name: string): void {
    this.showRowsOf(name);
    const latest = this.bars
      .filter((bar) => bar.content.name === name)
      .reduce<GanttBar | null>(
        (last, bar) => (last && last.content.from > bar.content.from ? last : bar),
        null,
      );
    if (latest) this.selectBar(latest.content.id);
  }

  private showRowsOf(name: string): void {
    const selected = this.selected();
    const rows = this.panelPeople().find((person) => person.name === name)?.institutions ?? [];
    const missing = rows.filter((row) => !selected.has(row));
    if (missing.length) this.setSelected(new Set([...selected, ...missing]));
  }

  protected selectBar(id: string, highlight: HighlightRef | null = null): void {
    this.setActiveHighlight(highlight);
    this.picked = [];
    this.pickedPersons.set([]);
    this.selectedEntry.set(null);
    this.selectedPick.set(null);
    this.paintSelected(id, null);
    this.showBar(id);
    /* A highlight lights its bar and leaves the card shut: its note says what the bar is. */
    this.cardOpen.set(highlight === null);
    this.reveal();
  }

  private showBar(id: string): void {
    this.selectedBar.set(this.bars.find((bar) => bar.content.id === id) ?? null);
    this.related.set(relatedTenures(this.bars, id));
  }

  /* One update for the bars, the point mark and the event alike: each `setOption`
     redraws every bar, whatever it touches. */
  private paintSelected(
    barId: string | null,
    pick: ChartPick | null,
    eventId: string | null = null,
  ): void {
    this.bars = paintSelection(this.bars, barId ?? this.picked, this.highlightBars());
    const point = pick?.point;
    const marked = point ? pick.chart : null;
    const series: object[] = [{ id: GANTT_SERIES_ID, data: this.bars }];
    /* By id: a plan's line shares its series' name. */
    if (this.markedChart && this.markedChart !== marked)
      series.push({ id: this.markedChart.id, markPoint: { data: [] } });
    if (marked && point) {
      series.push({
        id: marked.id,
        markPoint: pointMark(marked, point, this.money(), chartColor(this.charts(), marked)),
      });
    }
    this.markedChart = marked;
    series.push(...eventSelectionUpdate(this.events(), this.litEvent, eventId));
    this.litEvent = eventId;
    const lit = highlightOf(this.charts(), this.activeHighlight());
    series.push(...this.highlightSegments(lit));
    series.push(...buildHighlightLines(lit?.highlight ?? null));
    this.chart?.setOption({ series });
  }

  /** Brings what the card shows into view; only `always` moves a window that shows it. */
  protected reveal(always = false): void {
    const { from, to } = this.card() ?? {};
    const zoom = this.currentView().zoom;
    if (from === undefined || to === undefined || !zoom) return;
    const next = centeredZoom({ from, to }, zoom, this.axis, always);
    if (next) this.chart?.dispatchAction({ type: 'dataZoom', start: next.start, end: next.end });
  }

  private clearSelectionState(): void {
    this.picked = [];
    this.pickedPersons.set([]);
    this.selectedBar.set(null);
    this.selectedEntry.set(null);
    this.selectedPick.set(null);
    this.related.set([]);
    this.cardOpen.set(false);
    this.setActiveHighlight(null);
  }

  /* Another note draws other reference lines, so an open popover goes with the one it was on. */
  private setActiveHighlight(ref: HighlightRef | null): void {
    if (!sameHighlight(this.activeHighlight(), ref)) this.referencePick.set(null);
    this.activeHighlight.set(ref);
  }

  /* A second click on the same dashed line closes its popover; on another, moves it there. */
  private toggleReference(seriesId: string, index: number): void {
    const open = this.referencePick();
    if (open?.seriesId === seriesId && open.index === index) {
      this.closeReference();
      return;
    }
    this.referencePick.set({ seriesId, index });
    this.chart?.setOption({
      series: this.highlightSegments(highlightOf(this.charts(), this.activeHighlight())),
    });
    this.placeReference();
  }

  protected closeReference(): void {
    if (!this.referencePick()) return;
    this.referencePick.set(null);
    this.referenceAt.set(null);
    this.chart?.setOption({
      series: this.highlightSegments(highlightOf(this.charts(), this.activeHighlight())),
    });
  }

  private highlightSegments(lit: ReturnType<typeof highlightOf>): object[] {
    return buildHighlightSegments(
      this.charts(),
      lit,
      this.money(),
      this.lineShape(),
      this.referencePick(),
    );
  }

  /* Beside its dashed line. ECharts drops a mark with an end out of the zoom, and the popover
     goes with it until the line is back. */
  private placeReference(): void {
    const pick = this.referencePick();
    const note = this.referenceNote();
    const chart = this.chart;
    let place: ReferencePlace | null = null;
    if (pick && note && chart) {
      const pixel = ({ date, value }: ChartPoint) =>
        chart.convertToPixel({ seriesId: pick.seriesId }, [date, value]) as unknown as [
          number,
          number,
        ];
      const [start, end] = [pixel(note.from), pixel(note.to)];
      if (
        chart.containPixel({ gridIndex: 1 }, start) &&
        chart.containPixel({ gridIndex: 1 }, end)
      ) {
        /* The grid's rect is not on the public API; the whole chart stands in without it. */
        const grid = (chart as any)
          .getModel?.()
          .getComponent('grid', 1)
          ?.coordinateSystem?.getRect?.() ?? { x: 0, width: chart.getWidth() };
        place = referencePlace(start, end, grid, {
          width: chart.getWidth(),
          height: chart.getHeight(),
        });
      }
    }
    const was = this.referenceAt();
    if (place?.x !== was?.x || place?.y !== was?.y || place?.side !== was?.side)
      this.referenceAt.set(place);
  }

  private clearSelection(): void {
    this.clearSelectionState();
    this.paintSelected(null, null);
  }

  protected closeCard(): void {
    this.cardOpen.set(false);
  }

  /* One Escape, one dismissal: a dashed line's popover first, then the card, then the rows menu. */
  protected onEscape(): void {
    if (this.referencePick()) this.closeReference();
    else if (this.cardOpen()) this.closeCard();
    else this.closePanel();
  }

  private setPanelOpen(open: boolean): void {
    this.panelOpen.set(open);
    storePanelOpen(open);
  }

  protected closePanel(): void {
    if (!this.selected().size) return;
    this.setPanelOpen(false);
    this.focusedRole.set(null);
  }

  protected toggleRole(name: string): void {
    const next = new Set(this.selected());
    if (!next.delete(name)) next.add(name);
    this.setSelected(next);
  }

  private setSelected(next: ReadonlySet<string>): void {
    this.selected.set(next);
    storeSelection(next);
  }

  protected moveRow({ from, to }: RoleMove): void {
    const next = moveRole(this.order(), from, to);
    if (next === this.order()) return;
    this.order.set(next);
    storeOrder(next);
  }

  /** Restores the order only; the selection belongs to the two actions beside it. */
  protected resetOrder(): void {
    this.order.set(this.defaultOrder());
    clearStoredOrder();
  }
}
