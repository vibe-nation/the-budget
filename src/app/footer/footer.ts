import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, filter, map } from 'rxjs';

import { GithubStats, GithubStatsService } from './github-stats';

export const GITHUB_URL = 'https://github.com/vibe-nation/the-budget';
export const SITE_URL = 'https://vibe-nation.github.io/the-budget';

/**
 * The address of a page of the site, from the router's url: `/today?x=1` →
 * `…/the-budget/#/today`. The query is dropped, so a share carries the page,
 * not the reader's view of it.
 */
export function pageUrl(routerUrl: string): string {
  const path = routerUrl.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
  return path ? `${SITE_URL}/#/${path}` : `${SITE_URL}/`;
}

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  protected readonly githubUrl = GITHUB_URL;
  /** Null until the count arrives; stays null when GitHub cannot be reached. */
  protected readonly stats = signal<GithubStats | null>(null);

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** Facebook's share dialog for the page being read. */
  protected readonly facebookShareUrl = computed(
    () => 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(pageUrl(this.url())),
  );

  constructor() {
    const service = inject(GithubStatsService);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      service
        .get(this.githubUrl)
        /* On failure (offline, rate limit) the count stays hidden. */
        .pipe(
          takeUntilDestroyed(destroyRef),
          catchError(() => EMPTY),
        )
        .subscribe((s) => this.stats.set(s));
    });
  }
}
