import Document, { metadataOf } from "@/sections/Document";

const PATH = "/gdpr";

export const generateMetadata = () => metadataOf(PATH);

// The part of the agreement that is about personal data: the EU's own clauses, with the annexes filled in.
export default function GdprPage() {
  return <Document path={PATH} />;
}
