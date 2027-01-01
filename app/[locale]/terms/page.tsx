import Document, { metadataOf } from "@/sections/Document";

const PATH = "/terms";

export const generateMetadata = () => metadataOf(PATH);

// The agreement that every organization accepts when it signs up.
export default function TermsPage() {
  return <Document path={PATH} numbered />;
}
