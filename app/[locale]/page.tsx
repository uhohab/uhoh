import { getLocale } from "next-intl/server";
import { translationsOf } from "@/lib/languages";
import Badges from "@/sections/Badges";
import Cards from "@/sections/Cards";
import Contact from "@/sections/Contact";
import Facts from "@/sections/Facts";
import Fits from "@/sections/Fits";
import Frame from "@/sections/Frame";
import Hero from "@/sections/Hero";
import People from "@/sections/People";
import Questions from "@/sections/Questions";
import Safe from "@/sections/Safe";
import Steps from "@/sections/Steps";
import Try from "@/sections/Try";
import Why from "@/sections/Why";

export const generateMetadata = async () => ({ alternates: translationsOf("", await getLocale()) });

// The start page. Move a line to move that part of the page.
export default function Home() {
  return (
    <Frame>
      <Hero />
      <Badges />
      <Why />
      <Fits />
      <Try />
      <Steps />
      <Facts />
      <Cards />
      <Safe />
      <People />
      <Questions />
      <Contact />
    </Frame>
  );
}
