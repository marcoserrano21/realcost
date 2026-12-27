export type ShareLinkResult = "shared" | "copied" | "cancelled" | "failed";

export type ShareNavigatorLike = {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
};

export type CopyTextareaLike = {
  value: string;
  readOnly: boolean;
  style: Record<string, string>;
  setAttribute: (name: string, value: string) => void;
  focus?: () => void;
  select: () => void;
  setSelectionRange?: (start: number, end: number) => void;
};

export type CopyDocumentLike = {
  createElement: (tag: string) => CopyTextareaLike;
  body?: {
    appendChild: (node: CopyTextareaLike) => void;
    removeChild: (node: CopyTextareaLike) => void;
  } | null;
  execCommand?: (command: string) => boolean;
};

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: string }).name) : "";
  return name === "AbortError";
}

function tryExecCommandCopy(url: string, doc: CopyDocumentLike | undefined): boolean {
  if (!doc || typeof doc.createElement !== "function" || !doc.body || typeof doc.execCommand !== "function") {
    return false;
  }
  const textarea = doc.createElement("textarea");
  textarea.value = url;
  textarea.readOnly = true;
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";

  doc.body.appendChild(textarea);
  try {
    textarea.focus?.();
    textarea.select();
    textarea.setSelectionRange?.(0, url.length);
    return doc.execCommand("copy") === true;
  } catch {
    return false;
  } finally {
    try {
      doc.body.removeChild(textarea);
    } catch {
      // ignore cleanup error
    }
  }
}

/** Prefer the OS share sheet; never treat cancel as clipboard success. */
export async function shareLink(
  {
    title,
    text,
    url,
  }: {
    title: string;
    text: string;
    url: string;
  },
  env?: {
    navigator?: ShareNavigatorLike;
    document?: CopyDocumentLike;
  }
): Promise<ShareLinkResult> {
  const nav: ShareNavigatorLike | undefined =
    env && "navigator" in env
      ? env.navigator
      : typeof navigator !== "undefined"
        ? navigator
        : undefined;
  const doc: CopyDocumentLike | undefined =
    env && "document" in env
      ? env.document
      : typeof document !== "undefined"
        ? (document as unknown as CopyDocumentLike)
        : undefined;

  if (!nav) return "failed";

  if (typeof nav.share === "function") {
    try {
      await nav.share({ title, text, url });
      return "shared";
    } catch (error) {
      if (isAbortError(error)) return "cancelled";
      // Fall through to clipboard only when share failed for non-cancel reasons
    }
  }

  if (typeof nav.clipboard?.writeText === "function") {
    try {
      await nav.clipboard.writeText(url);
      return "copied";
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (tryExecCommandCopy(url, doc)) {
    return "copied";
  }

  return "failed";
}
