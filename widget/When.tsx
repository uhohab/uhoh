import { useTranslations } from "next-intl";
import Choices from "./Choices";
import type { Answers } from "./useReport";

// Whether the managers get it at once or the next morning. The time can give away who sent it, but some problems can't
// wait. So whoever reports has to choose, and nothing is chosen for them.
type Props = { chosen: Answers["when"]; onChoose: (answer: Answers) => void };
export default function When({ chosen, onChoose }: Props) {
  const t = useTranslations("Report.when");

  return (
    <Choices
      answers={(["now", "morning"] as const).map((when) => ({
        value: when,
        label: t(`${when}.label`),
        text: t(`${when}.text`),
      }))}
      chosen={chosen}
      onChoose={(when) => onChoose({ when })}
    />
  );
}
