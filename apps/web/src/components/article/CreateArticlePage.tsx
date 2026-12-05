"use client";

import { useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageLayout } from "@/components/layout";
import { ImagePickerField } from "@/components/media/ImagePickerField";
import { Button, Card, FormField, Input, Dropdown, Title, Text } from "@/components/ui";
import { useTranslation } from "@/providers/I18nProvider";
import { articleApi } from "@/api/article";
import {
  useArticleQuery,
  useArticleCategoriesQuery,
  useCreateArticleMutation,
  useUpdateArticleMutation,
  type Article,
  type ArticleStatus,
  type CreateArticleDto,
} from "@/hooks/article";
import { type SubmitState } from "./articleEditorTypes";
import { ModularEditor, type ModularEditorHandle } from "./ModularEditor";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { CategorySelect } from "./CategorySelect";
import { normalizeWebUrl } from "./articleEditorUtils";

function slugify(value: string) {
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
      .replace(/^-+|-+$/g, "") || `article-${Date.now()}`
  );
}

type CreateArticlePageProps = {
  afterSaveHref?: string;
};

export function CreateArticlePage({ afterSaveHref = "/article" }: CreateArticlePageProps) {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const editSlug = searchParams.get("slug") ?? undefined;
  const articleQuery = useArticleQuery(editSlug);

  if (editSlug && articleQuery.isLoading) {
    return (
      <PageLayout description={t("article.edit.loadingDescription")} eyebrow={t("page.article.eyebrow")} title={t("article.edit.title")}>
        <Card className="p-4 text-sm text-[var(--text-secondary)]">{t("article.edit.loading")}</Card>
      </PageLayout>
    );
  }

  if (editSlug && articleQuery.error) {
    return (
      <PageLayout description={t("article.edit.errorDescription")} eyebrow={t("page.article.eyebrow")} title={t("article.edit.title")}>
        <Card className="p-4 text-sm font-medium text-[var(--status-danger)]">
          {articleQuery.error instanceof Error ? articleQuery.error.message : t("article.edit.error")}
        </Card>
      </PageLayout>
    );
  }

  return (
    <ArticleEditorPage
      key={editSlug ?? "create"}
      afterSaveHref={afterSaveHref}
      editSlug={editSlug}
      initialArticle={articleQuery.data ?? null}
    />
  );
}

type ArticleEditorPageProps = {
  afterSaveHref: string;
  editSlug?: string;
  initialArticle: Article | null;
};

function ArticleEditorPage({ afterSaveHref, editSlug, initialArticle }: ArticleEditorPageProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const editorRef = useRef<ModularEditorHandle>(null);
  const createArticle = useCreateArticleMutation();
  const updateArticle = useUpdateArticleMutation(editSlug ?? "");

  const categoriesQuery = useArticleCategoriesQuery();
  const { locale } = useTranslation();
  const [activeLang, setActiveLang] = useState<"en" | "vi">(locale);

  const [titles, setTitles] = useState({
    en: initialArticle?.title_en || "",
    vi: initialArticle?.title_vi || "",
  });
  const [contents, setContents] = useState({
    en: initialArticle?.content_markdown_en || "",
    vi: initialArticle?.content_markdown_vi || "",
  });

  const [coverImageUrl, setCoverImageUrl] = useState(initialArticle?.cover_image_url ?? "");
  const [categoryId, setCategoryId] = useState(initialArticle?.category?.id ? String(initialArticle.category.id) : "");
  const [status, setStatus] = useState<ArticleStatus>(
    initialArticle?.status === "published" || initialArticle?.status === "internal"
      ? initialArticle.status
      : "draft",
  );
  const [submitState, setSubmitState] = useState<SubmitState>({ status: "idle", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLangChange = (newLang: "en" | "vi") => {
    if (newLang === activeLang) return;

    // Save current content to state before switching
    const currentEditorValue = editorRef.current?.getCleanedValue() || "";
    setContents((prev) => ({ ...prev, [activeLang]: currentEditorValue }));

    // Switch
    setActiveLang(newLang);

    // Load new content into editor
    editorRef.current?.setData(contents[newLang]);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitState({ status: "idle", message: "" });

    // Sync current editor value to contents state
    const currentEditorValue = editorRef.current?.getCleanedValue() || "";
    const finalContents = { ...contents, [activeLang]: currentEditorValue };

    const activeTitle = titles[activeLang];

    if (!activeTitle.trim()) {
      setSubmitState({ status: "error", message: t("article.create.titleRequired") });
      return;
    }

    if (!currentEditorValue.trim()) {
      setSubmitState({ status: "error", message: t("article.create.contentRequired") });
      return;
    }

    const coverUrl = coverImageUrl.trim();
    const normalizedCoverUrl = coverUrl ? normalizeWebUrl(coverUrl) : undefined;
    if (coverUrl && !normalizedCoverUrl) {
      setSubmitState({ status: "error", message: t("article.form.coverImageInvalid") });
      return;
    }

    setIsSubmitting(true);

    const nextSlug = editSlug || slugify(titles.en || titles.vi || "article");
    const payload: CreateArticleDto = {
      content_markdown_en: finalContents.en || finalContents.vi,
      content_markdown_vi: finalContents.vi || finalContents.en,
      ...(categoryId ? { category_id: Number(categoryId) } : {}),
      cover_image_url: normalizedCoverUrl ?? (editSlug ? "" : undefined),
      slug: nextSlug,
      title_en: titles.en || titles.vi,
      title_vi: titles.vi || titles.en,
    };

    try {
      let article = editSlug
        ? await updateArticle.mutateAsync({ ...payload, status })
        : await createArticle.mutateAsync(payload);

      if (!editSlug && status !== "draft") {
        article = await articleApi.update(article.slug, { status });
      }

      setSubmitState({
        status: "success",
        message: t(editSlug ? "article.edit.updated" : "article.create.created", { slug: article.slug }),
      });
      router.push(afterSaveHref);
      router.refresh();
    } catch (error) {
      setSubmitState({
        status: "error",
        message: error instanceof Error ? error.message : t("article.create.submitFailed"),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <PageLayout
      description={editSlug ? t("article.edit.description") : t("article.create.description")}
      eyebrow={t("page.article.eyebrow")}
      title={editSlug ? t("article.edit.title") : t("article.create.title")}
    >
      <Card className="mx-auto w-full min-w-0 max-w-5xl overflow-hidden border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-sm sm:p-6 lg:p-8">
        <form className="space-y-8" onSubmit={handleSubmit}>
          <div className="flex items-center justify-between gap-4">
            <Title as="h3" className="uppercase tracking-wider text-[var(--text-tertiary)]" tone="inherit" variant="micro">
              {t("placeholder.content")}
            </Title>
            <LanguageSelector activeLanguage={activeLang} onLanguageChange={handleLangChange} />
          </div>

          <FormField htmlFor="article-title" label={`${t("form.title")} (${activeLang.toUpperCase()})`}>
            <Input
              id="article-title"
              onChange={(event) => setTitles((prev) => ({ ...prev, [activeLang]: event.target.value }))}
              placeholder={t("article.create.titlePlaceholder")}
              required
              value={titles[activeLang]}
            />
          </FormField>

          <div className="grid min-w-0 gap-6 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <FormField htmlFor="article-cover-image-url" label={t("article.form.coverImageUrl")}>
              <ImagePickerField
                compact
                folder="articles"
                id="article-cover-image-url"
                onChange={setCoverImageUrl}
                placeholder={t("article.form.coverImagePlaceholder")}
                value={coverImageUrl}
              />
            </FormField>

            <FormField htmlFor="article-category" label={t("prayer.form.category")}>
              <CategorySelect
                categories={categoriesQuery.data ?? []}
                onChange={(val) => setCategoryId(val)}
                placeholder={t("prayer.form.categoryNone")}
                value={categoryId}
              />
            </FormField>

            <FormField htmlFor="article-status" label={t("article.form.permission")}>
              <Dropdown
                id="article-status"
                onChange={(event) => setStatus(event.target.value as ArticleStatus)}
                value={status}
              >
                <option value="published">{t("article.permission.public")}</option>
                <option value="internal">{t("article.permission.internal")}</option>
                <option value="draft">{t("article.permission.draft")}</option>
              </Dropdown>
            </FormField>
          </div>

          <ModularEditor
            label={`${t("article.create.editor")} (${activeLang.toUpperCase()})`}
            initialValue={contents[activeLang]}
            onChange={() => {}} // We use ref for submission
            ref={editorRef}
            placeholder={t("article.create.editorPlaceholder")}
            className="min-w-0 max-w-full"
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6">
            {submitState.message ? (
              <Text as="p" tone="inherit" variant="inherit"
                className={
                  submitState.status === "success"
                    ? "text-sm font-medium text-[var(--status-success)]"
                    : "text-sm font-medium text-[var(--status-danger)]"
                }
              >
                {submitState.message}
              </Text>
            ) : (
              <span />
            )}

            <div className="flex justify-end gap-4">
              <Button
                disabled={isSubmitting}
                onClick={() => window.history.back()}
                type="button"
                variant="ghost"
              >
                {t("common.cancel")}
              </Button>
              <Button variant="primary" isLoading={isSubmitting} type="submit">
                {isSubmitting ? t("article.create.submitting") : t("action.submit")}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </PageLayout>
  );
}
