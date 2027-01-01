import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { type ApiError, isWorthRetrying } from "@/lib/api";
import { today } from "@/lib/day";
import { type Risk, type Stop, stops } from "@/lib/risks";

// Milliseconds that a chosen answer shows before the next question, and before a new screen can be tapped.
const PAUSE = 300;
const REST = 500;

// What the visitor goes through before the report is sent, in order. The risk comes early, so whoever has something
// that isn't for Uhoh finds out before they write more.
const screens = ["before", "danger", "risk", "place", "when", "check"] as const;

export type Answers = {
  hasRead?: boolean;
  danger?: string;
  place?: string;
  risk?: Risk | Stop;
  when?: "now" | "morning";
};
export type Content = {
  id?: "organization" | "danger" | "risk" | "place" | "when" | "date";
  label: string;
  value: string;
  data?: Answers["risk" | "when"];
  isTyped?: boolean;
};
export type Send = (id: string, contents: Content[]) => Promise<void>;
type Problem = "refused" | "unsure" | "storage";

// Everything a report goes through, without how it looks:
// - `screen` is the one to show: one of the above, "outcome" after "Send", or "stop" when it isn't for Uhoh. The only
//   way from there is back.
// - Nobody gets past the first screen, and nothing can be sent, without ticking the box there. Nobody saves that they
//   did.
// - `answers` holds the words about the `danger` and the `place`, and the chosen `risk` and `when`, as far as they are
//   given. `hasRead` is only for the first screen, and is never sent.
// - `contents` is what will be sent. The check shows the same list, so only the day can differ: see `send`. Each part
//   has a `label` and a `value`, and `data` when the report says it in another way: a risk is a word from lib/risks.ts.
//   `isTyped` is true for what people write themselves.
// - `isResting` is true while nothing can be tapped.
// - `isSent` says whether it got there. If it didn't, the `problem` is "refused", or "storage" in the demo. Without an
//   answer, or with an error from the server, it is "unsure": it may have got there all the same, perhaps at once with
//   an email. So then it can't be changed, only sent again.
//
// Two promises must be kept. "This is the whole report": never send or save anything else, such as an account, an
// address or a phone. "The managers can’t see who you are": nothing that they get may show it, and not at what time it
// was sent either, unless whoever reports has chosen that. So they get the rest the next morning: see
// server/nightly.ts. The start page promises more: that people remain anonymous on their own phone, without wifi
// or VPN. What they write can still give them away, and both that page and the first screen say so.
//
// `onSend` gets a random id and the `contents`, and throws if they didn't get there. `onLeave` is for when a report is
// sent and they look at something else. Not while they write another, or if they looked away before it got there: then
// they have to see that it did, or they would send it again.
export function useReport(organization: string, onSend: Send, onLeave?: () => void) {
  const t = useTranslations("Report");
  const nameOf = useTranslations("Risk.answers");
  const [step, setStep] = useState(0); // index in `screens`
  const [answers, setAnswers] = useState<Answers>({});
  const [delivery, setDelivery] = useState<"sending" | "sent" | Problem | null>(null); // null before "Send"
  const [hasSent, setHasSent] = useState(false); // stays true when they begin another one
  const [isResting, setIsResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);
  const id = useRef<string>(null); // of the report, from the first try until it changes: the same one is only saved once

  const { hasRead = false, danger, place, risk, when } = answers;
  const contents = [
    { id: "organization", label: t("organization"), value: `ID ${organization}` },
    { id: "danger", label: t("danger.label"), value: danger?.trim(), isTyped: true },
    { id: "risk", label: t("risk.label"), value: risk && nameOf(risk), data: risk },
    { id: "place", label: t("place.label"), value: place?.trim(), isTyped: true },
    { id: "when", label: t("when.label"), value: when && t(`when.${when}.short`), data: when },
    { id: "date", label: t("date"), value: screens[step] === "check" && today() },
  ].filter(({ value }) => value) as Content[];

  const change = (changes: Answers) => setAnswers((current) => ({ ...current, ...changes }));

  // For a while nothing can be tapped, and then comes `then`. Otherwise a double tap would also answer the next question,
  // such as when the managers get the report, before anyone has read what that can show.
  const rest = (time: number, then = () => setIsResting(false)) => {
    setIsResting(true);
    clearTimeout(timer.current!);
    timer.current = setTimeout(then, time);
  };

  const goTo = (to: number) => {
    setStep(to);
    rest(REST);
  };

  const canGoOn = hasRead && !isResting;
  const next = () => {
    if (canGoOn) goTo(step + 1);
  };

  // Changes an answer and goes on.
  const choose = (changes: Answers) => {
    if (!canGoOn) return;
    change(changes);
    rest(PAUSE, () => goTo(step + 1));
  };

  const forgetTry = () => {
    setDelivery(null);
    id.current = null;
  };

  const back = () => {
    if (delivery === "unsure") return;
    goTo(step - 1);
    forgetTry();
  };

  const send = async () => {
    if (!canGoOn) return;
    setDelivery("sending");
    id.current ??= crypto.randomUUID();
    // The last screen may have been open since yesterday. With that day, the report would show a morning after the others
    // from then, and so tell when it was sent.
    const latest = contents.map((part) =>
      part.id === "date" ? { ...part, value: today() } : part,
    );
    try {
      await onSend(id.current, latest);
      setDelivery("sent");
      setHasSent(true);
      setAnswers({ when }); // all that the receipt needs: the next one to look at this page shouldn't find the rest
    } catch (error) {
      if ((error as Error).cause === "storage")
        setDelivery("storage"); // only in the demo
      else setDelivery(isWorthRetrying(error as ApiError) ? "unsure" : "refused");
    }
    rest(REST);
  };

  const restart = () => {
    goTo(0);
    setAnswers({});
    forgetTry();
  };

  const mayLeave = hasSent && !danger && !place;
  useEffect(() => {
    if (!mayLeave || !onLeave) return;
    const look = () => document.hidden && onLeave();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [mayLeave, onLeave]);

  const isSent = delivery === "sent";
  const isStopped = stops.includes(risk as Stop) && step > screens.indexOf("risk");
  const isAway = isSent || delivery === "sending";
  return {
    screen: isAway ? "outcome" : isStopped ? "stop" : screens[step],
    finished: isSent ? screens.length : step,
    total: screens.length,
    answers,
    contents,
    isSent,
    isResting,
    problem: isAway ? null : delivery,
    change,
    choose,
    next,
    back,
    send,
    restart,
  } as const;
}
