import { useTranslations } from "next-intl";
import { risks } from "@/lib/risks";
import Choices from "./Choices";
import type { Answers } from "./useReport";

// What could happen, from the mildest to the worst, or that it already has. The examples show where the line goes, as
// the last two can't be sent: see lib/risks.ts.
type Props = { chosen: Answers["risk"]; onChoose: (answer: Answers) => void };
export default function Risk({ chosen, onChoose }: Props) {
  const t = useTranslations("Risk");

  return (
    <Choices
      answers={([...risks, "happened"] as const).map((risk) => ({
        value: risk,
        label: t(`answers.${risk}`),
        text: t(`examples.${risk}`),
      }))}
      chosen={chosen}
      onChoose={(risk) => onChoose({ risk })}
    />
  );
}
