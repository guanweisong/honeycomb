import Card from "@/components/SectionCard";
import { Link } from "@/app/(blog)/lib/blog-navigation";
import { createServerClient } from "@/app/trpc/server";
import { normalizeMultiLangLocale } from "@/lib/i18n/multi-lang";
import { cacheLife, cacheTag, prefetch } from "next/cache";
import { BLOG_LIST_CACHE_TAG } from "@/lib/cache/public-cache-keys";

type RecommendationsProps = {
  categoryId: string;
  locale: ReturnType<typeof normalizeMultiLangLocale>;
  postId: string;
  title: string;
};

// One bounded public candidate pool per category, invalidated on post changes.
async function getRecommendationCandidates(categoryId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(BLOG_LIST_CACHE_TAG);
  const trpc = await createServerClient({
    requestContext: { requestId: "public-recommendation-prefetch" },
    skipRequestObservability: true,
  });
  return trpc.post.getRandomByCategory({ categoryId, limit: 30 });
}

export default async function Recommendations({
  categoryId,
  locale,
  postId,
  title,
}: RecommendationsProps) {
  await prefetch();

  let recommendations: Awaited<ReturnType<typeof getRecommendationCandidates>>;
  try {
    recommendations = await getRecommendationCandidates(categoryId);
  } catch {
    // Recommendations are optional and must not replace the article.
    return null;
  }

  const filteredRecommendations = recommendations.filter(
    (item) => item.id !== postId,
  );
  if (filteredRecommendations.length === 0) return null;

  // The database randomizes the pool. Rotate by article ID to vary the
  // selection without another query or nondeterministic prerender work.
  const start =
    Number.parseInt(postId.slice(-8), 16) % filteredRecommendations.length;
  const selected = [
    ...filteredRecommendations.slice(start),
    ...filteredRecommendations.slice(0, start),
  ].slice(0, 10);

  return (
    <Card title={title}>
      <ul className="leading-5 list-outside ml-4 mt-2 list-disc">
        {selected.map((item) => (
          <li key={item.id} className="my-2">
            <Link href={`/archives/${item.id}`} className="link-light">
              {item.title?.[locale] || item.quoteContent?.[locale]}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
