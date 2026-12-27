import type {
  Logger,
  Metrics,
  LogContext,
  MetricLabels,
} from "@/lib/observability/core/contracts";
import type { LogEvent, MetricName } from "@/lib/observability/core/names";

type Expect<T extends true> = T;
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// Independent compile-time checks retain the public call signatures without
// invoking a fake implementation just to assert that it exists.
export type ObservabilityContracts = [
  Expect<Equal<Parameters<Logger["info"]>, [LogEvent, LogContext?]>>,
  Expect<Equal<Parameters<Logger["warn"]>, [LogEvent, LogContext?]>>,
  Expect<Equal<Parameters<Logger["error"]>, [LogEvent, LogContext?]>>,
  Expect<Equal<Parameters<Metrics["increment"]>, [MetricName, MetricLabels?]>>,
  Expect<
    Equal<
      Parameters<Metrics["recordDuration"]>,
      [MetricName, number, MetricLabels?]
    >
  >,
];
