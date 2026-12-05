"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PageLayout } from "@/components/layout";
import { Badge, Card, Skeleton, Title, Text } from "@/components/ui";
import { useAuth } from "@/providers/AuthProvider";
import { useTranslation } from "@/providers/I18nProvider";
import { useArticleQuery, type Article } from "@/hooks/article";
import { markdownToHtml } from "./articleEditorUtils";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { getLocalizedField, type Locale } from "@/lib/i18n";
import { useState, useEffect } from "react";
import "./CkDocumentEditor.css";

type ArticleDetailPageProps = {
  initialArticle?: Article | null;
  slug: string;
};

type ArticleHeading = {
  id: string;
  level: number;
  text: string;
};

function isRichTextHtml(value: string) {
  return /<\/?(p|h[1-6]|ul|ol|li|blockquote|figure|img|video|iframe|table|thead|tbody|tr|td|th|a|strong|em|div|span)\b/i.test(
    value,
  );
}

function stripHtml(value: string) {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function slugifyHeading(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[đĐ]/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

function renderArticleBody(value: string) {
  const html = isRichTextHtml(value) ? value : markdownToHtml(value);
  const headings: ArticleHeading[] = [];
  const seenIds = new Map<string, number>();

  const htmlWithHeadingIds = html.replace(
    /<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (match, levelValue: string, attributes: string, content: string) => {
      const level = Number(levelValue);
      const text = stripHtml(content);
      if (!text || level > 4) return match;

      const existingId = attributes.match(/\sid=(["'])(.*?)\1/i)?.[2];
      const baseId = existingId || slugifyHeading(text);
      const nextCount = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, nextCount + 1);
      const id = nextCount === 0 ? baseId : `${baseId}-${nextCount + 1}`;

      headings.push({ id, level, text });

      if (existingId) {
        const nextAttributes =
          existingId === id
            ? attributes
            : attributes.replace(/\sid=(["']).*?\1/i, ` id="${id}"`);
        return `<h${levelValue}${nextAttributes}>${content}</h${levelValue}>`;
      }
      return `<h${levelValue}${attributes} id="${id}">${content}</h${levelValue}>`;
    },
  );

  return { headings, html: htmlWithHeadingIds };
}

export function ArticleDetailPage({ initialArticle, slug }: ArticleDetailPageProps) {
  const { t, locale, localize } = useTranslation();
  const { user } = useAuth();
  const articleQuery = useArticleQuery(slug, initialArticle);
  const article = articleQuery.data;
  const status = article?.status;
  const canEdit = user &&
    ["church_admin", "system_admin", "admin"].includes(user.role) &&
    user.permissions.some(({ action, resource }) => action === "update" && resource === "article");

  const [readerLang, setReaderLang] = useState<Locale>(locale);

  // Sync with global locale changes
  useEffect(() => {
    setReaderLang(locale);
  }, [locale]);

  const activeTitle = getLocalizedField(article, "title", readerLang);
  const activeBody = getLocalizedField(article, "content_markdown", readerLang);

  const renderedBody = useMemo(() => renderArticleBody(activeBody), [activeBody]);

  return (
    <PageLayout
      actions={
        article ? (
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[var(--text-secondary)]">
            <Badge uppercase>
              {status === "published" || status === "internal" || status === "draft"
                ? t(`article.status.${status}`)
                : status}
            </Badge>
            <span>{t("article.meta.by", { name: article.creator.username })}</span>
            {article.published_at ? (
              <span>
                {new Date(article.published_at).toLocaleDateString(locale, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            ) : null}
            {canEdit ? (
              <Link
                className="inline-flex h-9 items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--brand-muted)]"
                href={`/admin/articles/create?slug=${encodeURIComponent(article.slug)}`}
              >
                {t("action.edit")}
              </Link>
            ) : null}
          </div>
        ) : undefined
      }
      coverImage={article?.cover_image_url || undefined}
      eyebrow={
        article?.category
          ? localize(article.category, "name")
          : t("nav.article.label")
      }
      showHeroImage={Boolean(article?.cover_image_url)}
      title={activeTitle || t("nav.article.label")}
    >
      {articleQuery.isLoading ? (
        <div className="grid w-full gap-8 xl:grid-cols-[minmax(0,1fr)_16rem] xl:items-start">
          <Card className="space-y-5 border-0 p-6 shadow-none">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-8 w-2/5" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-3/4" />
          </Card>
          <Card className="space-y-3 p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </Card>
        </div>
      ) : null}

      {articleQuery.error ? (
        <Card className="p-6 text-sm font-medium text-[var(--status-danger)]">
          {articleQuery.error instanceof Error
            ? articleQuery.error.message
            : t("page.article.description")}
        </Card>
      ) : null}

      {article ? (
        <div className="grid w-full gap-8 xl:grid-cols-[minmax(0,1fr)_16rem] xl:items-start">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Article",
                headline: activeTitle,
                image: article.cover_image_url ? [article.cover_image_url] : [],
                datePublished: article.published_at,
                dateModified: article.updated_at,
                author: [
                  {
                    "@type": "Person",
                    name: article.creator.username,
                  },
                ],
              }),
            }}
          />
          <article className="grid min-w-0 gap-5">
            <Card className="min-w-0 overflow-hidden border-0 p-6 shadow-none">
              <div
                data-selectable-content="article"
                className="rich-text-headings min-w-0 scroll-smooth [overflow-wrap:anywhere] text-base leading-7 text-[var(--text-primary)] [&_.article-column]:min-w-0 [&_.article-columns-resize-handle]:hidden [&_.article-columns]:my-4 [&_.article-columns]:grid [&_.article-columns]:gap-4 [&_a]:font-semibold [&_a]:text-[var(--brand-primary)] [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--brand-primary)] [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-[var(--brand-muted)] [&_code]:px-1.5 [&_code]:py-0.5 [&_figcaption]:mt-2 [&_figcaption]:text-sm [&_figcaption]:text-[var(--text-secondary)] [&_figure]:my-5 [&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24 [&_h4]:scroll-mt-24 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-md [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_li]:my-0.5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-1 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-[var(--brand-muted)] [&_pre]:p-4 [&_strong]:font-semibold [&_table]:my-4 [&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--border-subtle)] [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-[var(--border-subtle)] [&_th]:bg-[var(--brand-muted)] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_video]:h-auto [&_video]:max-w-full [&_video]:rounded-md"
                dangerouslySetInnerHTML={{ __html: renderedBody.html }}
              />
            </Card>

            <Link
              className="inline-flex h-10 w-max items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--brand-muted)] focus:outline-none focus:ring-4 focus:ring-[var(--input-focus-ring)]"
              href="/article"
            >
              {t("nav.article.label")}
            </Link>
          </article>

          <aside className="xl:sticky xl:top-24">
            <Card className="p-4">
              <Title as="h2" variant="microSoft">{t("article.toc.title")}</Title>
              {renderedBody.headings.length > 0 ? (
                <nav className="mt-3 grid gap-1" aria-label={t("article.toc.navigationLabel")}>
                  {renderedBody.headings.map((heading) => (
                    <a
                      className={[
                        "rounded-md px-2 py-1.5 text-sm leading-5 text-[var(--text-secondary)] transition hover:bg-[var(--brand-muted)] hover:text-[var(--text-primary)]",
                        heading.level >= 3 ? "ml-3" : "",
                        heading.level >= 4 ? "ml-6 text-xs" : "",
                      ].join(" ")}
                      href={`#${heading.id}`}
                      key={heading.id}
                    >
                      {heading.text}
                    </a>
                  ))}
                </nav>
              ) : (
                <Text as="p" tone="inherit" variant="inherit" className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
                  {t("article.toc.empty")}
                </Text>
              )}
            </Card>
          </aside>
        </div>
      ) : null}
    </PageLayout>
  );
}
