import type { ReviewsClient, SentimentTrend } from "../../../shared/lib/marketplace-client";
import { percentOf } from "../../../shared/lib/review-words";

const barWidth = 24;
const barGap = 8;
const chartHeight = 80;

/** A bar per week, as tall as the share positive. Weeks with no review have no bar. The table below carries the same numbers as text. */
function TrendChart({ weeks }: { weeks: SentimentTrend["weeks"] }) {
  const width = weeks.length * (barWidth + barGap);
  return (
    <svg role="img" aria-label="Positive share of reviews by week, last 8 weeks. The table below has the numbers." viewBox={`0 0 ${width} ${chartHeight}`} width={width} height={chartHeight} className="trend-chart">
      <line x1="0" y1={chartHeight} x2={width} y2={chartHeight} stroke="currentColor" />
      {weeks.map((week, index) => {
        const height = Math.round((week.positiveShare ?? 0) * (chartHeight - 2));
        return <rect key={week.weekStart} x={index * (barWidth + barGap) + barGap / 2} y={chartHeight - height} width={barWidth} height={height} fill="currentColor" />;
      })}
    </svg>
  );
}

/** The sentiment trend on the seller dashboard (F-WEB-19): a text table and a simple chart of the last 8 weeks. Community lets only that seller read it. */
export async function SentimentTrendSection({ client, cookie, sellerId }: { client: ReviewsClient; cookie: string; sellerId: string }) {
  const trend = await client.getSentimentTrend(cookie, sellerId);
  return (
    <section aria-labelledby="trend-title" className="trend">
      <h2 id="trend-title">Review sentiment, last 8 weeks</h2>
      {trend.kind !== "ok" ? (
        <p>The review trend is not available right now.</p>
      ) : (
        <>
          <TrendChart weeks={trend.data.weeks} />
          <table className="listing-table">
            <caption>Positive share by week</caption>
            <thead>
              <tr>
                <th scope="col">Week starting</th>
                <th scope="col">Positive share</th>
                <th scope="col">Reviews</th>
              </tr>
            </thead>
            <tbody>
              {trend.data.weeks.map((week) => (
                <tr key={week.weekStart}>
                  <th scope="row" data-label="Week starting">
                    {week.weekStart}
                  </th>
                  <td data-label="Positive share">{week.positiveShare === undefined ? "No reviews" : percentOf(week.positiveShare)}</td>
                  <td data-label="Reviews">{week.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
