import { Page } from '../components/shell';
import { RangePicker, StatsView, TopLinks, useOverview, useRange } from '../components/stats';
import { ErrorText } from '../components/ui';

export function AnalyticsPage() {
  const range = useRange();
  const stats = useOverview(range.query);
  return (
    <Page title="Analitik">
      <RangePicker range={range} />
      <ErrorText error={stats.error} />
      {stats.data && !stats.error && (
        <StatsView stats={stats.data} stale={stats.isPlaceholderData}>
          <TopLinks links={stats.data.topLinks} search={range.search} />
        </StatsView>
      )}
    </Page>
  );
}
