'use client';

import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import './dialog.css';

/**
 * App-styled replacements for window.confirm / window.prompt / window.alert.
 * Mounted once in the locale layout; call `const dialog = useDialog()` anywhere, then
 * `if (await dialog.confirm({ ... }))` or `const name = await dialog.prompt({ ... })`.
 */

type Tone = 'default' | 'danger';

export type ConfirmOptions = {
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
  icon?: string;
};

export type PromptOptions = {
  title: string;
  body?: React.ReactNode;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  maxLength?: number;
};

export type AlertOptions = { title: string; body?: React.ReactNode; okLabel?: string; tone?: Tone; icon?: string };

type Request =
  | ({ kind: 'confirm'; resolve: (v: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; resolve: (v: string | null) => void } & PromptOptions)
  | ({ kind: 'alert'; resolve: () => void } & AlertOptions);

type DialogApi = {
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  prompt: (o: PromptOptions) => Promise<string | null>;
  alert: (o: AlertOptions) => Promise<void>;
};

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error('useDialog must be used inside <DialogProvider>');
  return api;
}

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);

  const confirm = useCallback(
    (o: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ kind: 'confirm', resolve, ...o })),
    [],
  );
  const prompt = useCallback(
    (o: PromptOptions) => new Promise<string | null>((resolve) => setRequest({ kind: 'prompt', resolve, ...o })),
    [],
  );
  const alert = useCallback((o: AlertOptions) => new Promise<void>((resolve) => setRequest({ kind: 'alert', resolve, ...o })), []);

  return (
    <DialogContext.Provider value={{ confirm, prompt, alert }}>
      {children}
      {request && <DialogView request={request} done={() => setRequest(null)} />}
    </DialogContext.Provider>
  );
}

function DialogView({ request, done }: { request: Request; done: () => void }) {
  const t = useTranslations('dialog');
  const titleId = useId();
  const [value, setValue] = useState(request.kind === 'prompt' ? (request.defaultValue ?? '') : '');
  const primary = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<Element | null>(null);

  const dismiss = useCallback(() => {
    if (request.kind === 'confirm') request.resolve(false);
    else if (request.kind === 'prompt') request.resolve(null);
    else request.resolve();
    done();
  }, [request, done]);

  const accept = () => {
    if (request.kind === 'confirm') request.resolve(true);
    else if (request.kind === 'prompt') {
      const v = value.trim();
      if (!v) return;
      request.resolve(v);
    } else request.resolve();
    done();
  };

  useEffect(() => {
    returnFocus.current = document.activeElement;
    if (request.kind === 'prompt') {
      input.current?.focus();
      input.current?.select();
    } else primary.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [request, dismiss]);

  const tone = request.kind === 'prompt' ? 'default' : (request.tone ?? 'default');
  const icon = request.kind === 'prompt' ? 'edit' : (request.icon ?? (tone === 'danger' ? 'warning' : 'info'));

  return (
    <div className="dl-back" onMouseDown={(e) => e.target === e.currentTarget && dismiss()}>
      <form
        className={`dl-box dl-box--${tone}`}
        role={tone === 'danger' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={(e) => {
          e.preventDefault();
          accept();
        }}
      >
        <span className="dl-icon" aria-hidden>
          <span className="msi">{icon}</span>
        </span>
        <h2 id={titleId}>{request.title}</h2>
        {request.body && <div className="dl-body">{request.body}</div>}
        {request.kind === 'prompt' && (
          <label className="dl-field">
            {request.label && <span>{request.label}</span>}
            <input
              ref={input}
              value={value}
              placeholder={request.placeholder}
              maxLength={request.maxLength ?? 80}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        <div className="dl-actions">
          {request.kind !== 'alert' && (
            <button type="button" className="dl-btn dl-btn--ghost" onClick={dismiss}>
              {request.cancelLabel ?? t('cancel')}
            </button>
          )}
          <button
            ref={primary}
            type="submit"
            className={`dl-btn${tone === 'danger' ? ' dl-btn--danger' : ''}`}
            disabled={request.kind === 'prompt' && !value.trim()}
          >
            {request.kind === 'alert' ? (request.okLabel ?? t('ok')) : (request.confirmLabel ?? t('confirm'))}
          </button>
        </div>
      </form>
    </div>
  );
}
