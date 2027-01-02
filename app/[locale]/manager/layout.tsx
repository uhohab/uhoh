import { getTranslations } from "next-intl/server";
import BrowserText from "@/components/BrowserText";

export async function generateMetadata() {
  const t = await getTranslations("Manager");
  return { title: t("name"), robots: { index: false } };
}

// What the manager's page and its demo have in common.
export default function ManagerLayout({ children }: LayoutProps<"/[locale]/manager">) {
  return (
    <BrowserText
      parts={[
        "Header",
        "Nav",
        "Footer",
        "Manager",
        "Account",
        "Fields",
        "SignUp",
        "NewTerms",
        "Settings",
        "Report",
        "Risk",
        "Examples",
      ]}
    >
      {children}
    </BrowserText>
  );
}
