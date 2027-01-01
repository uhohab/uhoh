import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";

// A browser may refuse clipboard access or have no clipboard API at all. So the text has to be in a field above it too.
export default function CopyButton({ label, text }: { label: string; text: string }) {
  const t = useTranslations("Manager");
  const [news, setNews] = useState<"copied" | "notCopied" | "">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNews("copied");
    } catch {
      setNews("notCopied");
    }
  };

  return (
    <>
      <Button label={label} variant="line" onClick={copy} />
      <span role="status">{news && t(news)}</span>
    </>
  );
}
