"use client";

import { Text, Title, cn } from "@/components/ui";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { useTranslation } from "@/providers/I18nProvider";
import dynamic from "next/dynamic";
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ForwardedRef,
} from "react";
import type { DecoupledEditor } from "ckeditor5";
import {
  hasMeaningfulRichHtml,
  isRichTextHtml,
  markdownToHtml,
} from "./articleEditorUtils";

const CkDocumentEditor = dynamic(() => import("./CkDocumentEditor"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-[36rem] place-items-center bg-[var(--bg-card)] text-sm font-semibold text-[var(--text-secondary)]">
      Loading editor...
    </div>
  ),
});

type ModularEditorProps = {
  initialValue: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
  lessonOutline?: boolean;
};

export type ModularEditorHandle = {
  getCleanedValue: () => string;
  setData: (value: string) => void;
};

function normalizeInitialValue(value: string, lessonOutline = false) {
  if (!value.trim()) return "";
  return isRichTextHtml(value) ? value : markdownToHtml(value, { lessonOutline });
}

export const ModularEditor = forwardRef(function ModularEditor(
  {
    initialValue,
    onChange,
    label = "Content",
    placeholder = "Write something...",
    className,
    lessonOutline = false,
  }: ModularEditorProps,
  ref: ForwardedRef<ModularEditorHandle>,
) {
  const { t } = useTranslation();
  const editorRef = useRef<DecoupledEditor | null>(null);
  const [contentHtml, setContentHtml] = useState(() =>
    normalizeInitialValue(initialValue, lessonOutline),
  );
  const [galleryOpen, setGalleryOpen] = useState(false);
  const normalizedInitialValue = useMemo(
    () => normalizeInitialValue(initialValue, lessonOutline),
    [initialValue, lessonOutline],
  );
  const openMediaLibrary = useCallback(() => setGalleryOpen(true), []);

  useImperativeHandle(ref, () => ({
    getCleanedValue: () => editorRef.current?.getData() ?? contentHtml,
    setData: (value: string) => {
      const normalized = normalizeInitialValue(value, lessonOutline);
      setContentHtml(normalized);
      if (editorRef.current) {
        editorRef.current.setData(normalized);
      }
    },
  }));

  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]",
        className,
      )}
    >
      <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 py-4">
        <Title as="h2" variant="subsection">{label}</Title>
        <Text className="mt-1" variant="small">
          {hasMeaningfulRichHtml(contentHtml) ? "Editing document content" : placeholder}
        </Text>
      </div>

      <CkDocumentEditor
        initialValue={normalizedInitialValue}
        onOpenMediaLibrary={openMediaLibrary}
        onChange={(value) => {
          setContentHtml(value);
          onChange(value);
        }}
        onReady={(editor) => {
          editorRef.current = editor;
        }}
        placeholder={placeholder}
      />

      <MediaPickerModal
        mediaKind="image"
        onClose={() => setGalleryOpen(false)}
        onSelect={(item) => {
          const editor = editorRef.current;
          if (!editor) return;
          editor.execute("insertImage", { source: [item.url] });
          editor.editing.view.focus();
        }}
        open={galleryOpen}
        title={t("media.picker.insertTitle")}
      />
    </div>
  );
});
