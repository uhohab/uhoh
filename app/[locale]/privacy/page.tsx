import Document, { metadataOf } from "@/sections/Document";

const PATH = "/privacy";

export const generateMetadata = () => metadataOf(PATH);

// What GDPR wants people to know, in plain words. Every sentence must stay true: change it together with the server.
export default function PrivacyPage() {
  return <Document path={PATH} />;
}
