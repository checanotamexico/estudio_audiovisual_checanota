import { createHash } from "node:crypto";

export type NewsInput = {
  sourceUrl: string;
  headline: string;
  summary?: string | null;
  publishedAt?: string | null;
  metadata?: Record<string, unknown>;
};

export type NormalizedNewsItem = {
  sourceUrl: string;
  headline: string;
  summary: string | null;
  publishedAt: string | null;
  contentHash: string;
  metadata: Record<string, unknown>;
};

function requireText(value: string, field: string): string {
  const normalized = value.trim();

  if (!normalized) {
    throw new Error(`NEWS_INVALID: ${field} is required`);
  }

  return normalized;
}

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error("NEWS_INVALID: publishedAt is not a valid date");
  }

  return date.toISOString();
}

export function normalizeNewsItem(input: NewsInput): NormalizedNewsItem {
  const sourceUrl = requireText(input.sourceUrl, "sourceUrl");
  const headline = requireText(input.headline, "headline");
  const summary = input.summary?.trim() || null;
  const publishedAt = normalizeDate(input.publishedAt);

  const canonicalContent = JSON.stringify({
    sourceUrl,
    headline,
    summary,
    publishedAt,
  });

  const contentHash = createHash("sha256")
    .update(canonicalContent, "utf8")
    .digest("hex");

  return {
    sourceUrl,
    headline,
    summary,
    publishedAt,
    contentHash,
    metadata: input.metadata ?? {},
  };
}