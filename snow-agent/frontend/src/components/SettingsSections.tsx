import { useEffect, useState } from "react";
import { usePatchPrefs, usePrefs, useConfig, useTelegramLink } from "../api/hooks";
import type { Prefs } from "../api/types";

function SavedNote({ show }: { show: boolean }) {
  return (
    <span role="status" className="text-xs text-success-ink">
      {show ? "Saved" : ""}
    </span>
  );
}

export function EmailSetting({ prefs }: { prefs: Prefs }) {
  const patch = usePatchPrefs();
  const [email, setEmail] = useState(prefs.email ?? "");
  useEffect(() => setEmail(prefs.email ?? ""), [prefs.email]);

  const save = () => {
    const next = email.trim() === "" ? null : email.trim();
    if (next !== prefs.email) patch.mutate({ email: next });
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="email-setting" className="text-sm font-medium">
        Email for plans and reports
      </label>
      <input
        id="email-setting"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        onBlur={save}
        className="w-full max-w-sm rounded border border-line-strong bg-surface px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <SavedNote show={patch.isSuccess} />
        {patch.isError && (
          <p role="alert" className="text-xs text-danger">
            {patch.error.message}
          </p>
        )}
      </div>
    </div>
  );
}

export function ExcludedAirlinesSetting({ prefs }: { prefs: Prefs }) {
  const patch = usePatchPrefs();
  const [value, setValue] = useState(prefs.excluded_airlines.join(", "));
  useEffect(() => setValue(prefs.excluded_airlines.join(", ")), [prefs.excluded_airlines]);

  const save = () => {
    const codes = value
      .split(/[\s,]+/)
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);
    if (codes.join(",") !== prefs.excluded_airlines.join(",")) patch.mutate({ excluded_airlines: codes });
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="airlines-setting" className="text-sm font-medium">
        Airlines to avoid
      </label>
      <input
        id="airlines-setting"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={save}
        placeholder="e.g. FR, W6"
        aria-describedby="airlines-help"
        className="w-full max-w-sm rounded border border-line-strong bg-surface px-3 py-2 text-sm"
      />
      <p id="airlines-help" className="text-xs text-muted">
        Two or three letter airline codes, separated by commas.
      </p>
      <div className="flex gap-2">
        <SavedNote show={patch.isSuccess} />
        {patch.isError && (
          <p role="alert" className="text-xs text-danger">
            {patch.error.message}
          </p>
        )}
      </div>
    </div>
  );
}

const LINK_POLL_MS = 3000;

export function TelegramSetting({ prefs }: { prefs: Prefs }) {
  const link = useTelegramLink();
  const patch = usePatchPrefs();
  const config = useConfig();
  const prefsQuery = usePrefs();
  const linked = prefs.telegram_chat_id !== null;
  const waiting = link.isSuccess && !linked;

  // After the code is issued, watch for the bot to record the chat.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void prefsQuery.refetch(), LINK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [waiting, prefsQuery]);

  const bot = config.data?.telegram_bot_username;
  const code = link.data?.code;

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Telegram</h3>
      {linked ? (
        <div className="flex items-center gap-3 text-sm">
          <span role="status">Telegram is linked.</span>
          <button
            onClick={() => patch.mutate({ telegram_chat_id: null })}
            disabled={patch.isPending}
            className="text-danger underline disabled:opacity-50"
          >
            Unlink
          </button>
        </div>
      ) : (
        <>
          <button
            onClick={() => link.mutate()}
            disabled={link.isPending}
            className="w-fit rounded border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted disabled:opacity-50"
          >
            {link.isSuccess ? "Get a new code" : "Link Telegram"}
          </button>
          {code && (
            <div className="rounded border border-info-line bg-info-soft p-3 text-sm text-info-ink">
              {bot ? (
                <p>
                  <a
                    className="font-medium underline"
                    href={`https://t.me/${bot}?start=${encodeURIComponent(code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Telegram to finish linking
                  </a>
                  . Press Start in the chat.
                </p>
              ) : (
                <p>
                  Send <code className="font-mono">/start {code}</code> to the Snow Intelligence bot.
                </p>
              )}
              <p className="mt-1 text-xs">
                The code works once and expires in {Math.round((link.data?.expires_in_seconds ?? 0) / 60)} minutes.
                This page updates when the link succeeds.
              </p>
            </div>
          )}
          {link.isError && (
            <p role="alert" className="text-sm text-danger">
              {link.error.message}
            </p>
          )}
        </>
      )}
    </div>
  );
}
