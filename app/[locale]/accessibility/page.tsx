import Document, { metadataOf } from "@/sections/Document";

const PATH = "/accessibility";

export const generateMetadata = () => metadataOf(PATH);

// How well this works for people with disabilities, and whom to tell if it doesn't. Every sentence must stay true.
export default function AccessibilityPage() {
  return <Document path={PATH} />;
}
