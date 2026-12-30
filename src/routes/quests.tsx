import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  INVITED_STEPS,
  QUESTS,
  TOTAL_POINTS,
  buildQuestReport,
  completeQuest,
  doneCount,
  isChecked,
  parseProgress,
  pointsOf,
  questHonesty,
  questsForDevice,
  rankFor,
  undoQuest,
  type Quest,
  type QuestDevice,
  type QuestProgress,
} from "@/lib/pixel/quests";

const STORE_KEY = "pixel.quests.v1";
const NAME_KEY = "pixel.quests.name";

/**
 * Quests — the open people-steps as small tasks for a phone or a computer.
 * A tally on this device; never PIX. Lab only.
 */
export const Route = createFileRoute("/quests")({
  validateSearch: (s: Record<string, unknown>): { device?: "phone" | "computer" } => {
    const d = s["device"];
    return d === "phone" || d === "computer" ? { device: d } : {};
  },
  head: () => ({
    meta: [
      { title: "PIXEL — quests: help finish the open steps" },
      {
        name: "description",
        content:
          "Small tasks anyone can do on a phone or a computer to help Pixel: hold a checked copy, read the genesis back, try the booth. Points are a tally, not PIX.",
      },
      { property: "og:title", content: "PIXEL — quests" },
      {
        property: "og:description",
        content: "Help finish the open steps. A phone is enough. Points are a tally, not PIX.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuestsPage,
});

const DEVICE_LABEL: Record<QuestDevice, string> = {
  phone: "Phone",
  computer: "Computer",
  either: "Phone or computer",
};

function QuestsPage() {
  const { device } = Route.useSearch();
  const [progress, setProgress] = useState<QuestProgress>({});
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setProgress(parseProgress(window.localStorage.getItem(STORE_KEY)));
    setName(window.localStorage.getItem(NAME_KEY) ?? "");
    setLoaded(true);
  }, []);

  function save(next: QuestProgress) {
    setProgress(next);
    setCopied(false);
    window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
  }

  const points = pointsOf(progress);
  const rank = rankFor(points);
  const list = questsForDevice(device ?? "either");
  const report = buildQuestReport(name, progress);

  return (
    <main className="continuity-desk shine-in-page min-h-screen text-foreground">
      <div className="continuity-glow" aria-hidden />
      <div className="relative mx-auto max-w-2xl px-5 py-12 md:py-16">
        <p className="font-pixel text-xs tracking-[0.32em] text-primary uppercase">
          Pixel · quests
        </p>
        <p className="mt-3">
          <Link
            to="/doors"
            className="font-pixel text-[11px] tracking-[0.24em] text-muted-foreground uppercase underline-offset-4 hover:text-primary hover:underline"
          >
            All doors
          </Link>
        </p>
        <h1 className="font-pixel mt-5 text-4xl font-bold tracking-tight md:text-5xl">
          Help finish Pixel
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Pixel is a working lab with steps still open. Some need a second pair of hands more than
          they need code. Pick a quest, follow the steps, and this page checks what it can.
        </p>

        <section
          aria-label="Your score"
          className="mt-8 border border-primary/50 bg-primary/10 px-4 py-4"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="min-w-0">
              <p className="font-pixel text-[11px] tracking-[0.22em] text-primary uppercase">
                Your tally
              </p>
              <p className="font-pixel mt-1 text-2xl font-bold" data-testid="quest-rank">
                {rank.name}
              </p>
            </div>
            <p className="font-pixel shrink-0 text-2xl font-bold" data-testid="quest-points">
              {points} <span className="text-sm text-muted-foreground">/ {TOTAL_POINTS}</span>
            </p>
          </div>
          <div
            className="mt-3 h-2 w-full bg-foreground/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={TOTAL_POINTS}
            aria-valuenow={points}
            aria-label="Points"
          >
            <div
              className="h-2 bg-primary"
              style={{ width: `${(points / TOTAL_POINTS) * 100}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-foreground/90" data-testid="quest-count">
            {loaded ? `${doneCount(progress)} of ${QUESTS.length} quests done.` : "Loading…"}{" "}
            {rank.next ? `${rank.next.at - points} more points to ${rank.next.name}.` : ""}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{questHonesty()}</p>
        </section>

        <nav aria-label="Show quests for" className="mt-8 flex flex-wrap gap-2">
          {(
            [
              { key: undefined, label: "All" },
              { key: "phone", label: "I have a phone" },
              { key: "computer", label: "I have a computer" },
            ] as const
          ).map((f) => (
            <Link
              key={f.label}
              to="/quests"
              search={f.key ? { device: f.key } : {}}
              className={
                device === f.key ? "continuity-btn inline-flex" : "continuity-btn-ghost inline-flex"
              }
            >
              {f.label}
            </Link>
          ))}
        </nav>

        <ol className="mt-8 space-y-6">
          {list.map((q, i) => (
            <QuestCard
              key={q.id}
              quest={q}
              number={i + 1}
              done={progress[q.id]}
              onDone={(input, note) => save(completeQuest(progress, q.id, input, note))}
              onUndo={() => save(undoQuest(progress, q.id))}
            />
          ))}
        </ol>

        <section className="mt-12 border border-border/60 bg-muted/40 p-5">
          <p className="font-pixel text-xs tracking-[0.22em] text-primary uppercase">
            Tell us what you did
          </p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Send your report</h2>
          <p className="mt-2 text-muted-foreground">
            Nothing leaves this device until you send it. Copy the report and send it to whoever
            invited you.
          </p>
          <label className="mt-4 block text-sm font-semibold" htmlFor="quest-name">
            Your name or nickname
          </label>
          <input
            id="quest-name"
            className="continuity-input mt-1"
            value={name}
            maxLength={60}
            onChange={(e) => {
              setName(e.target.value);
              setCopied(false);
              window.localStorage.setItem(NAME_KEY, e.target.value);
            }}
          />
          <label className="mt-4 block text-sm font-semibold" htmlFor="quest-report">
            Your report
          </label>
          <textarea
            id="quest-report"
            readOnly
            rows={8}
            className="continuity-input mt-1 font-mono text-xs"
            value={report}
            data-testid="quest-report"
          />
          <button
            type="button"
            className="continuity-btn mt-4"
            disabled={doneCount(progress) === 0}
            onClick={() => {
              void navigator.clipboard.writeText(report).then(
                () => setCopied(true),
                () => setCopied(false),
              );
            }}
          >
            {copied ? "Copied" : "Copy report"}
          </button>
        </section>

        <section className="mt-12">
          <p className="font-pixel text-xs tracking-[0.22em] text-muted-foreground uppercase">
            By invitation
          </p>
          <h2 className="font-pixel mt-2 text-2xl font-bold">Steps a button cannot finish</h2>
          <p className="mt-2 text-muted-foreground">
            These need a person, a machine or a planned day. If one fits you, say so in your report.
          </p>
          <ul className="mt-5 space-y-3">
            {INVITED_STEPS.map((s) => (
              <li key={s.title} className="border-l-2 border-foreground/25 pl-4">
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm text-muted-foreground">{s.needs}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function QuestCard({
  quest,
  number,
  done,
  onDone,
  onUndo,
}: {
  quest: Quest;
  number: number;
  done: { at: string; note?: string } | undefined;
  onDone: (input: string, note: string) => void;
  onUndo: () => void;
}) {
  const [input, setInput] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const ask = quest.ask;

  function submit(value: string) {
    try {
      onDone(value, note);
      setError("");
      setInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again");
    }
  }

  return (
    <li
      data-testid={`quest-${quest.id}`}
      className={`border p-5 ${done ? "border-primary/60 bg-primary/10" : "border-border/60 bg-background/60"}`}
    >
      <p className="font-pixel text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
        Quest {number} · {DEVICE_LABEL[quest.device]} · about {quest.minutes} min · {quest.points}{" "}
        points · {isChecked(quest) ? "checked here" : "your word"}
      </p>
      <h2 className="font-pixel mt-2 text-2xl font-bold">
        {done ? "✓ " : ""}
        {quest.title}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">Why it helps: {quest.helps}</p>

      {done ? (
        <div className="mt-4">
          <p className="font-semibold" data-testid={`quest-${quest.id}-done`}>
            Done — {quest.points} points.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{quest.notProved}</p>
          {done.note ? <p className="mt-2 text-sm">Your note: {done.note}</p> : null}
          <button type="button" className="mt-3 text-sm underline" onClick={onUndo}>
            Undo
          </button>
        </div>
      ) : (
        <>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground/90">
            {quest.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {quest.to ? (
            <Link to={quest.to} className="continuity-btn-ghost mt-4 inline-flex">
              {quest.toLabel ?? "Open"}
            </Link>
          ) : null}

          <div className="mt-5 border-t border-foreground/15 pt-4">
            {ask.kind === "text" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(input);
                }}
              >
                <label className="block text-sm font-semibold" htmlFor={`in-${quest.id}`}>
                  {ask.label}
                </label>
                <input
                  id={`in-${quest.id}`}
                  className="continuity-input mt-1 font-mono"
                  value={input}
                  placeholder={ask.placeholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button type="submit" className="continuity-btn mt-3" disabled={!input.trim()}>
                  Check my answer
                </button>
              </form>
            ) : null}

            {ask.kind === "choice" ? (
              <fieldset>
                <legend className="text-sm font-semibold">{ask.question}</legend>
                <div className="mt-2 grid gap-2">
                  {ask.options.map((o, idx) => (
                    <button
                      key={o}
                      type="button"
                      className="continuity-btn-ghost justify-start text-left normal-case"
                      onClick={() => submit(String(idx))}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null}

            {ask.kind === "word" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(input);
                }}
              >
                {ask.noteLabel ? (
                  <>
                    <label className="block text-sm font-semibold" htmlFor={`note-${quest.id}`}>
                      {ask.noteLabel}
                    </label>
                    <textarea
                      id={`note-${quest.id}`}
                      rows={3}
                      maxLength={600}
                      className="continuity-input mt-1"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </>
                ) : null}
                <label className="mt-3 flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1 size-4"
                    checked={input === "yes"}
                    onChange={(e) => setInput(e.target.checked ? "yes" : "")}
                  />
                  <span>{ask.label}</span>
                </label>
                <button type="submit" className="continuity-btn mt-3" disabled={input !== "yes"}>
                  Mark done
                </button>
              </form>
            ) : null}

            {error ? (
              <p role="alert" className="mt-3 text-sm font-semibold text-destructive">
                {error}
              </p>
            ) : null}
          </div>
        </>
      )}
    </li>
  );
}
